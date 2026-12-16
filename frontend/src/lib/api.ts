/**
 * バックエンド (FastAPI, Phase 3) の API。開発時は Vite の /api プロキシ経由で呼ぶ。
 * 静的 Web 版（GitHub Pages）にはバックエンドがないため、呼び出しは失敗する。
 * その場合は画面に「バックエンドに接続できません」と表示する。
 */

export interface OrbitParams {
  epoch_utc: string;
  altitude_km: number;
  eccentricity: number;
  inclination_deg: number;
  raan_deg: number;
  aop_deg: number;
  true_anomaly_deg: number;
  duration_h: number;
}

export type RunStatus = "queued" | "running" | "succeeded" | "failed";

export interface RunRecord {
  id: string;
  label: string;
  status: RunStatus;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  params: OrbitParams;
  error: string | null;
}

export interface MissionSummary {
  id: string;
  title: string;
  defaults: OrbitParams;
}

export interface FieldError {
  field: string;
  message: string;
}

export const OFFLINE_MESSAGE =
  "バックエンドに接続できません。make backend で起動してから再読み込みしてください。";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly fieldErrors: FieldError[] = [],
  ) {
    super(message);
  }
}

export const API_BASE = "/api";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, init);
  } catch {
    throw new ApiError(OFFLINE_MESSAGE, 0);
  }
  const type = response.headers.get("content-type") ?? "";
  if (!type.includes("application/json") && !response.ok) {
    // 静的配信やプロキシ先がないときは HTML や空の 404/502 が返る
    throw new ApiError(OFFLINE_MESSAGE, response.status);
  }
  if (response.status === 204) return undefined as T;
  const body: unknown = type.includes("application/json") ? await response.json() : await response.text();
  if (!response.ok) {
    const data = body as { message?: string; errors?: FieldError[] };
    if (data.errors) {
      throw new ApiError("入力に誤りがあります。各項目の表示を確認してください。", response.status, data.errors);
    }
    throw new ApiError(data.message ?? `要求を処理できませんでした（HTTP ${response.status}）。`, response.status);
  }
  return body as T;
}

export const api = {
  health: () => request<{ status: string; gmat_runner: string }>("/health"),
  missions: () => request<MissionSummary[]>("/missions"),
  runs: () => request<RunRecord[]>("/runs"),
  createRun: (label: string, params: Record<string, unknown>) =>
    request<RunRecord>("/runs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ label, params }),
    }),
  deleteRun: (id: string) => request<void>(`/runs/${encodeURIComponent(id)}`, { method: "DELETE" }),
  runScript: (id: string) => request<string>(`/runs/${encodeURIComponent(id)}/script`),
  runLog: (id: string) => request<string>(`/runs/${encodeURIComponent(id)}/log`),
  runCzmlUrl: (id: string) => `${API_BASE}/runs/${encodeURIComponent(id)}/czml`,
};
