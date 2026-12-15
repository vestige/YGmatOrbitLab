import { Cartesian3, type Entity, JulianDate, Matrix4, ReferenceFrame, type Viewer } from "cesium";
import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "./components/Icon";
import { Status, type StatusLevel } from "./components/Status";
import { StatusBar, type StatusBarItem, lastReceiveItem } from "./components/StatusBar";
import {
  applyCanvasStyle,
  createViewer,
  entitiesById,
  inertialCameraListener,
  loadCzml,
} from "./lib/cesiumViewer";
import { distanceKm, type SatelliteState, satelliteStateAt } from "./lib/satelliteState";
import { addStarField, type StarField } from "./lib/stars";
import { formatElapsed, formatUtc, formatUtcInput, parseUtc } from "./lib/timeFormat";
import { tokenColor } from "./lib/tokens";
import { MISSIONS, type MissionEntry } from "./missions";

const SPEEDS = [1, 10, 60, 300, 1800];

type Theme = "dark" | "light";
const THEME_KEY = "ygmatorbitlab.theme";

/** URL パラメータ: ?t=<開始からの経過秒>&view=inertial&play=1&theme=light&stars=0&starNames=0（共有・動作確認用） */
const INITIAL = (() => {
  const params = new URLSearchParams(window.location.search);
  const t = Number(params.get("t"));
  const theme = params.get("theme") ?? window.localStorage.getItem(THEME_KEY);
  return {
    elapsedS: Number.isFinite(t) && t > 0 ? t : 0,
    inertialView: params.get("view") === "inertial",
    play: params.get("play") === "1",
    showStars: params.get("stars") !== "0",
    showStarNames: params.get("starNames") !== "0",
    theme: (theme === "light" ? "light" : "dark") as Theme,
  };
})();

type LoadState = { kind: "loading" } | { kind: "ready" } | { kind: "error"; message: string };

interface SatelliteRow {
  key: string;
  state: SatelliteState | undefined;
  /** Cesium が ICRF→地球固定系に変換した位置と、GMAT EarthFixed の差 [m] */
  icrfConversionDiffM: number | undefined;
}

interface Snapshot {
  time: Date;
  elapsedS: number;
  durationS: number;
  rows: SatelliteRow[];
  separationKm: number | undefined;
}

function fmt(value: number | undefined, digits: number, unit: string): string {
  return value === undefined || Number.isNaN(value) ? "—" : `${value.toFixed(digits)} ${unit}`;
}

export default function App() {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<Viewer | null>(null);
  const entitiesRef = useRef<Map<string, Entity>>(new Map());
  const cameraListenerRef = useRef<(() => void) | null>(null);
  const starFieldRef = useRef<StarField | null>(null);

  const [theme, setTheme] = useState<Theme>(INITIAL.theme);
  const [mission, setMission] = useState<MissionEntry | undefined>(MISSIONS[0]);
  const [load, setLoad] = useState<LoadState>({ kind: "loading" });
  const [reloadCount, setReloadCount] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [multiplier, setMultiplier] = useState(60);
  const [showOrbit, setShowOrbit] = useState(true);
  const [showGroundTrack, setShowGroundTrack] = useState(true);
  const [inertialView, setInertialView] = useState(INITIAL.inertialView);
  const [showStars, setShowStars] = useState(INITIAL.showStars);
  const [showStarNames, setShowStarNames] = useState(INITIAL.showStarNames);
  const [visible, setVisible] = useState<Record<string, boolean>>({});
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [jumpText, setJumpText] = useState("");
  const [jumpError, setJumpError] = useState<string | null>(null);

  // テーマ（ダークが既定）
  useEffect(() => {
    document.documentElement.classList.remove("theme-dark", "theme-light");
    document.documentElement.classList.add(`theme-${theme}`);
    window.localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  // Viewer の生成（1 回だけ）
  useEffect(() => {
    if (!containerRef.current) return;
    const viewer = createViewer(containerRef.current);
    viewerRef.current = viewer;
    starFieldRef.current = addStarField(viewer, {
      point: tokenColor("--color-canvas-star"),
      labelText: tokenColor("--color-canvas-star-label"),
      labelOutline: tokenColor("--color-canvas-label-outline"),
      font: '16px "Noto Sans JP", sans-serif',
    });
    return () => {
      starFieldRef.current?.destroy();
      starFieldRef.current = null;
      viewer.destroy();
      viewerRef.current = null;
    };
  }, []);

  // ミッションの CZML を読み込む
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || !mission) return;
    let cancelled = false;
    setLoad({ kind: "loading" });
    setSnapshot(null);
    entitiesRef.current = new Map();
    loadCzml(viewer, `${import.meta.env.BASE_URL}${mission.czml}`)
      .then((source) => {
        if (cancelled) return;
        entitiesRef.current = entitiesById(source);
        applyCanvasStyle(entitiesRef.current, mission.satellites, (token) => tokenColor(token));
        setVisible(Object.fromEntries(mission.satellites.map((s) => [s.key, true])));
        viewer.clock.currentTime = JulianDate.addSeconds(
          viewer.clock.startTime,
          INITIAL.elapsedS,
          new JulianDate(),
        );
        viewer.clock.shouldAnimate = INITIAL.play;
        setMultiplier(viewer.clock.multiplier);
        setPlaying(viewer.clock.shouldAnimate);
        setJumpText(formatUtcInput(JulianDate.toDate(viewer.clock.currentTime)));
        viewer.zoomTo(source);
        setLoad({ kind: "ready" });
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        console.error(e);
        setLoad({
          kind: "error",
          message: `${mission.id} のエフェメリスを読み込めませんでした。make czml を実行してから再読み込みしてください。`,
        });
      });
    return () => {
      cancelled = true;
    };
  }, [mission, reloadCount]);

  // 時刻ごとの衛星状態（描画負荷を抑えるため 200 ms 間隔で更新）
  const updateSnapshot = useCallback(() => {
    const viewer = viewerRef.current;
    if (!viewer || !mission || entitiesRef.current.size === 0) return;
    const clock = viewer.clock;
    const time = clock.currentTime;
    const rows: SatelliteRow[] = mission.satellites.map(({ key }) => {
      const marker = entitiesRef.current.get(key);
      const orbit = entitiesRef.current.get(`${key}/orbit-inertial`);
      const state = marker ? satelliteStateAt(marker, time) : undefined;
      const viaCesium = orbit?.position?.getValueInReferenceFrame(time, ReferenceFrame.FIXED);
      return {
        key,
        state,
        icrfConversionDiffM:
          state && viaCesium ? Cartesian3.distance(state.positionFixedM, viaCesium) : undefined,
      };
    });
    const [a, b] = rows;
    setSnapshot({
      time: JulianDate.toDate(time),
      elapsedS: JulianDate.secondsDifference(time, clock.startTime),
      durationS: JulianDate.secondsDifference(clock.stopTime, clock.startTime),
      rows,
      separationKm:
        a?.state && b?.state ? distanceKm(a.state.positionFixedM, b.state.positionFixedM) : undefined,
    });
    setPlaying(clock.shouldAnimate);
  }, [mission]);

  useEffect(() => {
    const id = window.setInterval(updateSnapshot, 200);
    return () => window.clearInterval(id);
  }, [updateSnapshot]);

  // 表示切り替え
  useEffect(() => {
    if (!mission) return;
    for (const s of mission.satellites) {
      const on = visible[s.key] ?? true;
      const marker = entitiesRef.current.get(s.key);
      const orbit = entitiesRef.current.get(`${s.key}/orbit-inertial`);
      const track = entitiesRef.current.get(`${s.key}/ground-track`);
      if (marker) marker.show = on;
      if (orbit) orbit.show = on && showOrbit;
      if (track) track.show = on && showGroundTrack;
    }
  }, [visible, showOrbit, showGroundTrack, mission, load]);

  // 3 等星までの星
  useEffect(() => {
    starFieldRef.current?.setShow(showStars, showStarNames);
  }, [showStars, showStarNames]);

  // 慣性系カメラ
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer) return;
    cameraListenerRef.current?.();
    cameraListenerRef.current = null;
    if (inertialView) {
      cameraListenerRef.current = viewer.scene.postUpdate.addEventListener(
        inertialCameraListener(viewer),
      );
    } else {
      viewer.camera.lookAtTransform(Matrix4.IDENTITY); // 地球固定系に戻す
    }
  }, [inertialView]);

  const withViewer = (fn: (viewer: Viewer) => void) => () => {
    const viewer = viewerRef.current;
    if (viewer) fn(viewer);
  };
  const togglePlay = withViewer((viewer) => {
    viewer.clock.shouldAnimate = !viewer.clock.shouldAnimate;
    setPlaying(viewer.clock.shouldAnimate);
  });
  const resetTime = withViewer((viewer) => {
    viewer.clock.currentTime = viewer.clock.startTime.clone();
    updateSnapshot();
  });
  const changeSpeed = (m: number) =>
    withViewer((viewer) => {
      viewer.clock.multiplier = m;
      setMultiplier(m);
    })();
  const seekElapsed = (seconds: number) =>
    withViewer((viewer) => {
      viewer.clock.currentTime = JulianDate.addSeconds(
        viewer.clock.startTime,
        seconds,
        new JulianDate(),
      );
      updateSnapshot();
    })();

  const jumpToTime = (event: FormEvent) => {
    event.preventDefault();
    const viewer = viewerRef.current;
    if (!viewer) return;
    const start = JulianDate.toDate(viewer.clock.startTime);
    const stop = JulianDate.toDate(viewer.clock.stopTime);
    const target = parseUtc(jumpText);
    if (!target || target < start || target > stop) {
      setJumpError(
        `時刻を読み取れませんでした。${formatUtc(start)} から ${formatUtc(stop)} までを、2026-01-01 12:00:00 の形で入力してください。`,
      );
      return;
    }
    setJumpError(null);
    seekElapsed((target.getTime() - start.getTime()) / 1000);
  };

  const ephemerisItem: StatusBarItem = (() => {
    const levels: Record<LoadState["kind"], [StatusLevel, string]> = {
      loading: ["standby", "読み込み中"],
      ready: ["normal", "読み込み済み"],
      error: ["critical", "読み込み失敗"],
    };
    const [level, text] = mission ? levels[load.kind] : (["off", "ミッションなし"] as const);
    return { id: "ephemeris", label: "エフェメリス", level, text };
  })();
  const statusItems: StatusBarItem[] = [
    ephemerisItem,
    { id: "satellite", label: "衛星", level: "off", text: "未接続" },
    { id: "alerts", label: "未対応アラート", level: "off", text: "未接続" },
    { id: "next-aos", label: "次の AOS", level: "off", text: "地上局未設定" },
    lastReceiveItem(undefined, new Date()),
  ];

  const ready = load.kind === "ready";

  return (
    <div className="layout">
      <header className="top">
        <StatusBar items={statusItems} />
        <nav className="nav" aria-label="画面の切り替え">
          <span className="brand">YGmatOrbitLab</span>
          <ul className="nav-list">
            <li>
              <a className="nav-link" href={import.meta.env.BASE_URL} aria-current="page">
                軌道表示
              </a>
            </li>
          </ul>
          <a className="nav-external" href={`${import.meta.env.BASE_URL}licenses/THIRD_PARTY_NOTICES.md`}>
            ライセンス
          </a>
          <button
            type="button"
            className="button"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          >
            <Icon name={theme === "dark" ? "sun" : "moon"} />
            {theme === "dark" ? "ライト表示にする" : "ダーク表示にする"}
          </button>
        </nav>
      </header>

      <aside className="panel left" aria-label="表示の設定">
        <section>
          <h2 id="mission-heading">ミッション</h2>
          {mission ? (
            <select
              aria-labelledby="mission-heading"
              value={mission.id}
              onChange={(e) => setMission(MISSIONS.find((m) => m.id === e.target.value))}
            >
              {MISSIONS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id} {m.title}
                </option>
              ))}
            </select>
          ) : (
            <p className="state-message">
              ミッションがありません。missions/ にミッションを追加し、make czml を実行してください。
            </p>
          )}
        </section>

        {mission && (
          <section>
            <h2>表示する衛星</h2>
            {mission.satellites.map((s) => (
              <label key={s.key} className="check">
                <input
                  type="checkbox"
                  checked={visible[s.key] ?? true}
                  onChange={(e) => setVisible({ ...visible, [s.key]: e.target.checked })}
                />
                <span className="swatch" style={{ background: `var(${s.colorToken})` }} />
                <span>{s.label}</span>
              </label>
            ))}
          </section>
        )}

        <section>
          <h2>表示する線</h2>
          <label className="check">
            <input
              type="checkbox"
              checked={showOrbit}
              onChange={(e) => setShowOrbit(e.target.checked)}
            />
            <span>慣性系の軌道 1 周分</span>
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={showGroundTrack}
              onChange={(e) => setShowGroundTrack(e.target.checked)}
            />
            <span>地上軌跡 24 時間</span>
          </label>
        </section>

        <section>
          <h2>星</h2>
          <label className="check">
            <input
              type="checkbox"
              data-testid="toggle-stars"
              checked={showStars}
              onChange={(e) => setShowStars(e.target.checked)}
            />
            <span>3 等星までの星</span>
          </label>
          <label className="check">
            <input
              type="checkbox"
              data-testid="toggle-star-names"
              checked={showStarNames}
              disabled={!showStars}
              onChange={(e) => setShowStarNames(e.target.checked)}
            />
            <span>星の名前</span>
          </label>
        </section>

        <section>
          <h2>カメラ</h2>
          <label className="check">
            <input
              type="checkbox"
              checked={inertialView}
              onChange={(e) => setInertialView(e.target.checked)}
            />
            <span>慣性系に固定する</span>
          </label>
        </section>
      </aside>

      <main className="viewer" aria-label="3D 表示">
        <div ref={containerRef} className="cesium" />
        {load.kind === "loading" && mission && (
          <div className="viewer-state" role="status">
            <Status level="standby" text="エフェメリスを読み込んでいます" />
          </div>
        )}
        {load.kind === "error" && (
          <div className="viewer-state" role="alert">
            <Status level="critical" text="読み込み失敗" />
            <p>{load.message}</p>
            <button type="button" className="button" onClick={() => setReloadCount((n) => n + 1)}>
              <Icon name="reload" />
              再読み込み
            </button>
          </div>
        )}
      </main>

      <aside className="panel right" aria-label="衛星の状態">
        <h2>衛星の状態</h2>
        {!ready || !snapshot || !mission ? (
          <p className="state-message">
            {load.kind === "error"
              ? "エフェメリスがないため表示できません。3D 表示の再読み込みを押してください。"
              : "エフェメリスの読み込みが終わると表示します。"}
          </p>
        ) : (
          <>
            <table className="state-table">
              <thead>
                <tr>
                  <th scope="col">項目</th>
                  {mission.satellites.map((s) => (
                    <th scope="col" key={s.key}>
                      <span className="swatch" style={{ background: `var(${s.colorToken})` }} />
                      {s.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">力学モデル</th>
                  {mission.satellites.map((s) => (
                    <td key={s.key} className="text">
                      {s.model}
                    </td>
                  ))}
                </tr>
                {(
                  [
                    ["緯度", (r) => fmt(r.state?.latitudeDeg, 4, "°")],
                    ["経度", (r) => fmt(r.state?.longitudeDeg, 4, "°")],
                    ["高度", (r) => fmt(r.state?.altitudeKm, 3, "km")],
                    ["慣性系の速さ", (r) => fmt(r.state?.inertialSpeedKmPerS, 4, "km/s")],
                    ["Cesium の ICRF 変換差", (r) => fmt(r.icrfConversionDiffM, 1, "m")],
                  ] as [string, (r: SatelliteRow) => string][]
                ).map(([label, value]) => (
                  <tr key={label}>
                    <th scope="row">{label}</th>
                    {snapshot.rows.map((r) => (
                      <td key={r.key} className="value">
                        {value(r)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <table className="state-table">
              <tbody>
                <tr>
                  <th scope="row">2 機の距離</th>
                  <td className="value">{fmt(snapshot.separationKm, 2, "km")}</td>
                </tr>
              </tbody>
            </table>
          </>
        )}
      </aside>

      <section className="timebar" aria-label="時刻の操作">
        <div className="timebar-row">
          <div className="group">
            <button type="button" className="button" onClick={togglePlay} disabled={!ready}>
              <Icon name={playing ? "pause" : "play"} />
              {playing ? "停止" : "再生"}
            </button>
            <button type="button" className="button" onClick={resetTime} disabled={!ready}>
              <Icon name="first" />
              先頭へ
            </button>
          </div>
          <fieldset className="group">
            <legend className="group-label">倍速</legend>
            {SPEEDS.map((m) => (
              <button
                type="button"
                key={m}
                className="button toggle"
                aria-pressed={m === multiplier}
                onClick={() => changeSpeed(m)}
                disabled={!ready}
              >
                {m} 倍
              </button>
            ))}
          </fieldset>
          <dl className="sim-time">
            <dt>シミュレーション時刻</dt>
            <dd className="value" data-testid="sim-time">
              {snapshot ? formatUtc(snapshot.time) : "—"}
            </dd>
            <dt>経過</dt>
            <dd className="value">{snapshot ? formatElapsed(snapshot.elapsedS) : "—"}</dd>
          </dl>
        </div>
        <div className="timebar-row">
          <label className="slider">
            <span className="group-label">経過時間</span>
            <input
              type="range"
              min={0}
              max={snapshot?.durationS ?? 0}
              step={60}
              value={snapshot?.elapsedS ?? 0}
              onChange={(e) => seekElapsed(Number(e.target.value))}
              disabled={!ready}
            />
          </label>
          <form className="jump" onSubmit={jumpToTime} noValidate>
            <label className="group-label" htmlFor="jump-time">
              移動先の時刻 UTC
            </label>
            <input
              id="jump-time"
              className="datetime"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              spellCheck={false}
              data-datetime="utc"
              value={jumpText}
              onChange={(e) => setJumpText(e.target.value)}
              aria-invalid={jumpError !== null}
              aria-describedby={jumpError ? "jump-error" : undefined}
              disabled={!ready}
            />
            <button type="submit" className="button primary" disabled={!ready}>
              <Icon name="jump" />
              この時刻へ移動
            </button>
          </form>
        </div>
        {jumpError && (
          <p id="jump-error" className="form-error" role="alert">
            <Status level="caution" text={jumpError} />
          </p>
        )}
      </section>
    </div>
  );
}
