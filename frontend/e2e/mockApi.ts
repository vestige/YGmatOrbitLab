import { resolve } from "node:path";
import type { Page, Route } from "@playwright/test";

/**
 * バックエンド API の代わり（ブラウザ内で /api を差し替える）。GMAT もバックエンドも不要。
 * 解析結果の CZML には、コミット済みの参照出力から作った public/data/01-leo.czml を使う。
 */

export const DEFAULTS = {
  epoch_utc: "2026-01-01 00:00:00",
  altitude_km: 500,
  eccentricity: 0,
  inclination_deg: 51.6,
  raan_deg: 0,
  aop_deg: 0,
  true_anomaly_deg: 0,
  duration_h: 24,
};

interface Run {
  id: string;
  label: string;
  status: "queued" | "running" | "succeeded" | "failed";
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  params: typeof DEFAULTS;
  error: string | null;
}

export function sampleRuns(): Run[] {
  return [
    {
      id: "aaaaaaaaaaaa",
      label: "太陽同期軌道",
      status: "succeeded",
      created_at: "2026-12-16T01:00:00Z",
      started_at: "2026-12-16T01:00:01Z",
      finished_at: "2026-12-16T01:00:03Z",
      params: { ...DEFAULTS, altitude_km: 800, inclination_deg: 98.6, duration_h: 3 },
      error: null,
    },
    {
      id: "bbbbbbbbbbbb",
      label: "",
      status: "failed",
      created_at: "2026-12-16T00:50:00Z",
      started_at: "2026-12-16T00:50:01Z",
      finished_at: "2026-12-16T00:50:02Z",
      params: DEFAULTS,
      error: "GMAT の実行に失敗しました。実行ログを確認し、条件を見直してください。",
    },
  ];
}

const CZML = resolve(process.cwd(), "public/data/01-leo.czml");

export async function mockApi(page: Page, runs: Run[] = sampleRuns()) {
  const state = { runs, created: 0 };
  const json = (route: Route, body: unknown, status = 200) =>
    route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^.*\/api/, "");
    const method = request.method();

    if (path === "/health") return json(route, { status: "ok", gmat_runner: "docker" });
    if (path === "/missions") {
      return json(route, [{ id: "01-leo", title: "仮想 LEO 衛星の 24 時間軌道解析", defaults: DEFAULTS }]);
    }
    if (path === "/runs" && method === "GET") return json(route, state.runs);
    if (path === "/runs" && method === "POST") {
      const body = request.postDataJSON() as { label: string; params: Record<string, unknown> };
      if (typeof body.params.altitude_km !== "number" || body.params.altitude_km < 200) {
        return json(
          route,
          { errors: [{ field: "altitude_km", message: "200 以上にしてください" }] },
          422,
        );
      }
      state.created += 1;
      const run: Run = {
        id: `c${String(state.created).padStart(11, "0")}`,
        label: body.label,
        status: "queued",
        created_at: "2026-12-16T02:00:00Z",
        started_at: null,
        finished_at: null,
        params: body.params as typeof DEFAULTS,
        error: null,
      };
      state.runs = [run, ...state.runs];
      return json(route, run, 201);
    }
    const m = /^\/runs\/([0-9a-f]{12})(\/\w+)?$/.exec(path);
    if (m) {
      const [, id, sub] = m;
      const run = state.runs.find((r) => r.id === id);
      if (!run) return json(route, { message: `解析 ${id} は見つかりません。` }, 404);
      if (method === "DELETE") {
        state.runs = state.runs.filter((r) => r.id !== id);
        return route.fulfill({ status: 204 });
      }
      if (sub === "/czml") return route.fulfill({ path: CZML, contentType: "application/json" });
      if (sub === "/script") {
        return route.fulfill({ contentType: "text/plain", body: "GMAT LeoSat.SMA = 7178.1363;\n" });
      }
      if (sub === "/log") return route.fulfill({ contentType: "text/plain", body: "Mission run completed.\n" });
      return json(route, run);
    }
    return json(route, { message: "見つかりません。" }, 404);
  });
  return state;
}

/** バックエンドが起動していない状態（静的 Web 版と同じ） */
export async function mockOffline(page: Page) {
  await page.route("**/api/**", (route) => route.fulfill({ status: 502, body: "" }));
}
