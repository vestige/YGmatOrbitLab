import { useCallback, useEffect, useMemo, useState } from "react";
import { Icon } from "./components/Icon";
import type { StatusLevel } from "./components/Status";
import { StatusBar, type StatusBarItem, lastReceiveItem } from "./components/StatusBar";
import { api, type RunRecord } from "./lib/api";
import { routeHref, useRoute } from "./lib/route";
import { MISSIONS, runSource } from "./missions";
import { type LoadState, OrbitScreen } from "./screens/OrbitScreen";
import { RunsScreen } from "./screens/RunsScreen";

type Theme = "dark" | "light";
const THEME_KEY = "ygmatorbitlab.theme";

const INITIAL_THEME: Theme = (() => {
  const theme =
    new URLSearchParams(window.location.search).get("theme") ??
    window.localStorage.getItem(THEME_KEY);
  return theme === "light" ? "light" : "dark";
})();

/** バックエンドの接続確認の間隔 [ms] */
const HEALTH_INTERVAL_MS = 10_000;

/**
 * 画面の外枠。上部の状態バーとナビゲーション、テーマ、バックエンドとの接続を受け持ち、
 * 現在の画面（軌道表示 / 解析の実行）を表示する。
 */
export default function App() {
  const route = useRoute();
  const [theme, setTheme] = useState<Theme>(INITIAL_THEME);
  const [backendOnline, setBackendOnline] = useState<boolean | undefined>(undefined);
  const [runs, setRuns] = useState<RunRecord[]>([]);
  const [ephemeris, setEphemeris] = useState<LoadState["kind"]>("loading");

  useEffect(() => {
    document.documentElement.classList.remove("theme-dark", "theme-light");
    document.documentElement.classList.add(`theme-${theme}`);
    window.localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  // バックエンドの接続確認と、軌道表示で選べる完了済みの解析
  const refreshRuns = useCallback(async () => {
    try {
      await api.health();
      setBackendOnline(true);
      setRuns(await api.runs());
    } catch {
      setBackendOnline(false);
      setRuns([]);
    }
  }, []);

  useEffect(() => {
    void refreshRuns();
    const id = window.setInterval(refreshRuns, HEALTH_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [refreshRuns]);

  const sources = useMemo(
    () => [...MISSIONS, ...runs.filter((r) => r.status === "succeeded").map(runSource)],
    [runs],
  );

  const ephemerisItem = ((): StatusBarItem => {
    const levels: Record<LoadState["kind"], [StatusLevel, string]> = {
      loading: ["standby", "読み込み中"],
      ready: ["normal", "読み込み済み"],
      error: ["critical", "読み込み失敗"],
      empty: ["off", "データなし"],
    };
    const [level, text] = levels[ephemeris];
    return { id: "ephemeris", label: "エフェメリス", level, text };
  })();

  // エフェメリスは軌道表示の画面だけで読み込むため、その画面でだけ表示する
  const statusItems: StatusBarItem[] = [
    ...(route.screen === "orbit" ? [ephemerisItem] : []),
    {
      id: "backend",
      label: "バックエンド",
      level: backendOnline === undefined ? "standby" : backendOnline ? "normal" : "off",
      text: backendOnline === undefined ? "確認中" : backendOnline ? "接続中" : "未接続",
    },
    { id: "satellite", label: "衛星", level: "off", text: "未接続" },
    { id: "alerts", label: "未対応アラート", level: "off", text: "未接続" },
    { id: "next-aos", label: "次の AOS", level: "off", text: "地上局未設定" },
    lastReceiveItem(undefined, new Date()),
  ];

  const navItems = [
    { screen: "orbit" as const, label: "軌道表示" },
    { screen: "runs" as const, label: "解析の実行" },
  ];

  return (
    <div className={route.screen === "runs" ? "layout layout-runs" : "layout"}>
      <header className="top">
        <StatusBar items={statusItems} />
        <nav className="nav" aria-label="画面の切り替え">
          <span className="brand">YGmatOrbitLab</span>
          <ul className="nav-list">
            {navItems.map((item) => (
              <li key={item.screen}>
                <a
                  className="nav-link"
                  href={routeHref({ screen: item.screen })}
                  aria-current={route.screen === item.screen ? "page" : undefined}
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
          <a
            className="nav-external"
            href={`${import.meta.env.BASE_URL}licenses/THIRD_PARTY_NOTICES.md`}
          >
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

      {route.screen === "orbit" ? (
        <OrbitScreen
          sources={sources}
          initialSourceId={route.runId ? `run:${route.runId}` : undefined}
          onLoadStateChange={setEphemeris}
        />
      ) : (
        <RunsScreen backendOnline={backendOnline} onRunsChanged={refreshRuns} />
      )}
    </div>
  );
}
