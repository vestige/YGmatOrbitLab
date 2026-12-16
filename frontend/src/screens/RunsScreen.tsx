import { type FormEvent, useCallback, useEffect, useState } from "react";
import { Dialog } from "../components/Dialog";
import { Icon } from "../components/Icon";
import { Status, type StatusLevel } from "../components/Status";
import { ApiError, api, type FieldError, type OrbitParams, type RunRecord, type RunStatus, OFFLINE_MESSAGE } from "../lib/api";
import { routeHref } from "../lib/route";
import { formatUtc } from "../lib/timeFormat";

/** 入力欄。文字のまま保持し、検証はバックエンドが行う（エラーは項目ごとに表示する） */
type FormValues = Record<keyof OrbitParams | "label", string>;

const FIELDS: { key: keyof OrbitParams; label: string; unit: string; datetime?: boolean }[] = [
  { key: "epoch_utc", label: "元期 UTC", unit: "", datetime: true },
  { key: "altitude_km", label: "高度", unit: "km" },
  { key: "eccentricity", label: "離心率", unit: "" },
  { key: "inclination_deg", label: "軌道傾斜角", unit: "°" },
  { key: "raan_deg", label: "昇交点赤経", unit: "°" },
  { key: "aop_deg", label: "近地点引数", unit: "°" },
  { key: "true_anomaly_deg", label: "真近点角", unit: "°" },
  { key: "duration_h", label: "伝播時間", unit: "時間" },
];

const STATUS: Record<RunStatus, [StatusLevel, string]> = {
  queued: ["standby", "待機中"],
  running: ["standby", "実行中"],
  succeeded: ["normal", "完了"],
  failed: ["critical", "失敗"],
};

/** 待機中・実行中の解析があるときの一覧の更新間隔 [ms] */
const POLL_MS = 2000;

function toForm(params: OrbitParams, label = ""): FormValues {
  return {
    label,
    epoch_utc: params.epoch_utc,
    altitude_km: String(params.altitude_km),
    eccentricity: String(params.eccentricity),
    inclination_deg: String(params.inclination_deg),
    raan_deg: String(params.raan_deg),
    aop_deg: String(params.aop_deg),
    true_anomaly_deg: String(params.true_anomaly_deg),
    duration_h: String(params.duration_h),
  };
}

/** 数値の欄は数値に変換して送る。数値にならない文字はそのまま送り、バックエンドのエラーを表示する */
export function toRequest(values: FormValues): Record<string, unknown> {
  const params: Record<string, unknown> = {};
  for (const { key, datetime } of FIELDS) {
    const text = values[key].trim();
    params[key] = datetime || text === "" || Number.isNaN(Number(text)) ? text : Number(text);
  }
  return params;
}

export function summary(params: OrbitParams): string {
  return `高度 ${params.altitude_km} km、傾斜角 ${params.inclination_deg}°、${params.duration_h} 時間`;
}

type ListState = { kind: "loading" } | { kind: "ready"; runs: RunRecord[] } | { kind: "error"; message: string };
type TextDialog = { title: string; text: string | undefined; error?: string };

export function RunsScreen({
  backendOnline,
  onRunsChanged,
}: {
  backendOnline: boolean | undefined;
  onRunsChanged: () => void;
}) {
  const [defaults, setDefaults] = useState<OrbitParams | null>(null);
  const [values, setValues] = useState<FormValues | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [list, setList] = useState<ListState>({ kind: "loading" });
  const [deleting, setDeleting] = useState<RunRecord | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [textDialog, setTextDialog] = useState<TextDialog | null>(null);

  const loadRuns = useCallback(async () => {
    try {
      setList({ kind: "ready", runs: await api.runs() });
    } catch (e) {
      setList({ kind: "error", message: e instanceof ApiError ? e.message : OFFLINE_MESSAGE });
    }
  }, []);

  const loadAll = useCallback(async () => {
    setList({ kind: "loading" });
    try {
      const missions = await api.missions();
      const base = missions.find((m) => m.id === "01-leo") ?? missions[0];
      if (base) {
        setDefaults(base.defaults);
        setValues((current) => current ?? toForm(base.defaults));
      }
    } catch {
      // 一覧の読み込みでもエラーになるので、そちらで表示する
    }
    await loadRuns();
  }, [loadRuns]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // バックエンドが後から起動したら読み直す
  useEffect(() => {
    if (backendOnline && list.kind === "error") void loadAll();
  }, [backendOnline, list.kind, loadAll]);

  // 待機中・実行中の解析がある間は、一覧を定期的に更新する
  const active = list.kind === "ready" && list.runs.some((r) => r.status === "queued" || r.status === "running");
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(async () => {
      await loadRuns();
      onRunsChanged();
    }, POLL_MS);
    return () => window.clearInterval(id);
  }, [active, loadRuns, onRunsChanged]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!values) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await api.createRun(values.label.trim(), toRequest(values));
      setFieldErrors({});
      await loadRuns();
      onRunsChanged();
    } catch (e) {
      if (e instanceof ApiError && e.fieldErrors.length > 0) {
        setFieldErrors(Object.fromEntries(e.fieldErrors.map((f: FieldError) => [f.field, f.message])));
        setSubmitError(e.message);
      } else {
        setSubmitError(e instanceof Error ? e.message : OFFLINE_MESSAGE);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    try {
      await api.deleteRun(deleting.id);
      setDeleting(null);
      setDeleteError(null);
      await loadRuns();
      onRunsChanged();
    } catch (e) {
      setDeleteError(e instanceof Error ? e.message : OFFLINE_MESSAGE);
    }
  };

  const showText = async (title: string, load: () => Promise<string>) => {
    setTextDialog({ title, text: undefined });
    try {
      const text = await load();
      setTextDialog({ title, text: text || "まだ出力がありません。" });
    } catch (e) {
      setTextDialog({ title, text: "", error: e instanceof Error ? e.message : OFFLINE_MESSAGE });
    }
  };

  const offline = list.kind === "error";

  return (
    <>
      <section className="panel runs-form" aria-labelledby="form-heading">
        <h2 id="form-heading">解析の条件</h2>
        {!values ? (
          <p className="state-message">
            {offline ? "バックエンドに接続すると、条件を入力できます。" : "条件の初期値を読み込んでいます。"}
          </p>
        ) : (
          <form className="param-form" onSubmit={submit} noValidate>
            <div className="field">
              <label htmlFor="field-label">名前</label>
              <div className="field-input">
                <input
                  id="field-label"
                  type="text"
                  value={values.label}
                  maxLength={40}
                  autoComplete="off"
                  aria-invalid={fieldErrors.label !== undefined}
                  onChange={(e) => setValues({ ...values, label: e.target.value })}
                />
                <span className="unit" />
              </div>
              {fieldErrors.label && (
                <p className="field-error">
                  <Status level="caution" text={fieldErrors.label} />
                </p>
              )}
            </div>
            {FIELDS.map((f) => (
              <div className="field" key={f.key}>
                <label htmlFor={`field-${f.key}`}>{f.label}</label>
                <div className="field-input">
                  <input
                    id={`field-${f.key}`}
                    className={f.datetime ? "datetime" : "number"}
                    type="text"
                    inputMode={f.datetime ? "numeric" : "decimal"}
                    autoComplete="off"
                    spellCheck={false}
                    data-datetime={f.datetime ? "utc" : undefined}
                    value={values[f.key]}
                    aria-invalid={fieldErrors[f.key] !== undefined}
                    aria-describedby={fieldErrors[f.key] ? `error-${f.key}` : undefined}
                    onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}
                  />
                  <span className="unit">{f.unit}</span>
                </div>
                {fieldErrors[f.key] && (
                  <p className="field-error" id={`error-${f.key}`}>
                    <Status level="caution" text={fieldErrors[f.key]} />
                  </p>
                )}
              </div>
            ))}
            {submitError && (
              <p className="form-error" role="alert">
                <Status level="caution" text={submitError} />
              </p>
            )}
            <div className="form-actions">
              <button
                type="button"
                className="button"
                disabled={!defaults}
                onClick={() => {
                  if (defaults) setValues(toForm(defaults, values.label));
                  setFieldErrors({});
                  setSubmitError(null);
                }}
              >
                <Icon name="reload" />
                01-leo の条件に戻す
              </button>
              <button type="submit" className="button primary" disabled={submitting || offline}>
                <Icon name="play" />
                解析を実行する
              </button>
            </div>
          </form>
        )}
      </section>

      <section className="panel runs-list" aria-labelledby="list-heading">
        <h2 id="list-heading">解析の一覧</h2>
        {list.kind === "loading" && (
          <p className="state-message" role="status">
            <Status level="standby" text="解析の一覧を読み込んでいます" />
          </p>
        )}
        {list.kind === "error" && (
          <div className="state-block" role="alert">
            <Status level="off" text={list.message} />
            <button type="button" className="button" onClick={() => void loadAll()}>
              <Icon name="reload" />
              再読み込み
            </button>
          </div>
        )}
        {list.kind === "ready" && list.runs.length === 0 && (
          <p className="state-message">まだ解析がありません。左の条件で解析を実行してください。</p>
        )}
        {list.kind === "ready" && list.runs.length > 0 && (
          <table className="state-table runs-table">
            <thead>
              <tr>
                <th scope="col">状態</th>
                <th scope="col">名前</th>
                <th scope="col">作成時刻</th>
                <th scope="col">条件</th>
                <th scope="col">操作</th>
              </tr>
            </thead>
            <tbody>
              {list.runs.map((run) => {
                const [level, text] = STATUS[run.status];
                return (
                  <tr key={run.id} data-testid={`run-${run.id}`}>
                    <td className="nowrap">
                      <Status level={level} text={text} />
                    </td>
                    <td className="text">
                      {run.label || run.id}
                      {run.error && (
                        <p className="run-error">
                          <Status level="critical" text={run.error} />
                        </p>
                      )}
                    </td>
                    <td className="value">{formatUtc(new Date(run.created_at))}</td>
                    <td className="text">{summary(run.params)}</td>
                    <td>
                      <div className="row-actions">
                        {run.status === "succeeded" && (
                          <a className="button" href={routeHref({ screen: "orbit", runId: run.id })}>
                            <Icon name="jump" />
                            軌道表示で開く
                          </a>
                        )}
                        <button
                          type="button"
                          className="button"
                          onClick={() => void showText("GMAT スクリプト", () => api.runScript(run.id))}
                        >
                          スクリプト
                        </button>
                        <button
                          type="button"
                          className="button"
                          onClick={() => void showText("実行ログ", () => api.runLog(run.id))}
                        >
                          実行ログ
                        </button>
                        <button
                          type="button"
                          className="button"
                          disabled={run.status === "queued" || run.status === "running"}
                          onClick={() => {
                            setDeleteError(null);
                            setDeleting(run);
                          }}
                        >
                          削除
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      <Dialog
        open={deleting !== null}
        title="解析を削除しますか"
        onClose={() => setDeleting(null)}
        actions={
          <>
            <button type="button" className="button" onClick={() => setDeleting(null)}>
              やめる
            </button>
            <button type="button" className="button danger" onClick={() => void confirmDelete()}>
              削除する
            </button>
          </>
        }
      >
        <p>
          「{deleting?.label || deleting?.id}」の条件と GMAT の出力を削除します。削除すると元に戻せません。
        </p>
        {deleteError && (
          <p role="alert">
            <Status level="caution" text={deleteError} />
          </p>
        )}
      </Dialog>

      <Dialog
        open={textDialog !== null}
        title={textDialog?.title ?? ""}
        wide
        onClose={() => setTextDialog(null)}
        actions={
          <button type="button" className="button" onClick={() => setTextDialog(null)}>
            閉じる
          </button>
        }
      >
        {textDialog?.error ? (
          <Status level="caution" text={textDialog.error} />
        ) : textDialog?.text === undefined ? (
          <Status level="standby" text="読み込んでいます" />
        ) : (
          <pre className="code">{textDialog.text}</pre>
        )}
      </Dialog>
    </>
  );
}
