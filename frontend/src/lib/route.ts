import { useEffect, useState } from "react";

/**
 * 画面の切り替えは URL のハッシュで行う（#/ と #/runs）。
 * GitHub Pages のような静的配信でも、再読み込みで 404 にならない。
 * 軌道表示で解析結果を開くときは #/?run=<id> とする。
 */
export type Screen = "orbit" | "runs";

export interface Route {
  screen: Screen;
  runId: string | undefined;
}

export function parseRoute(hash: string): Route {
  const [path, query = ""] = hash.replace(/^#/, "").split("?");
  const params = new URLSearchParams(query);
  const runId = params.get("run") ?? undefined;
  return {
    screen: path === "/runs" ? "runs" : "orbit",
    runId: runId && /^[0-9a-f]{12}$/.test(runId) ? runId : undefined,
  };
}

export function routeHref(route: Partial<Route> & { screen: Screen }): string {
  if (route.screen === "runs") return "#/runs";
  return route.runId ? `#/?run=${route.runId}` : "#/";
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseRoute(window.location.hash));
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return route;
}
