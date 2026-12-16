import { describe, expect, it } from "vitest";
import { parseRoute, routeHref } from "./route";

describe("route", () => {
  it("parses screens and run ids from the hash", () => {
    expect(parseRoute("")).toEqual({ screen: "orbit", runId: undefined });
    expect(parseRoute("#/runs")).toEqual({ screen: "runs", runId: undefined });
    expect(parseRoute("#/?run=0123456789ab")).toEqual({ screen: "orbit", runId: "0123456789ab" });
  });

  it("ignores malformed run ids", () => {
    expect(parseRoute("#/?run=../../etc").runId).toBeUndefined();
    expect(parseRoute("#/?run=ABC").runId).toBeUndefined();
  });

  it("builds hrefs that parse back", () => {
    const href = routeHref({ screen: "orbit", runId: "0123456789ab" });
    expect(parseRoute(href).runId).toBe("0123456789ab");
    expect(parseRoute(routeHref({ screen: "runs" })).screen).toBe("runs");
  });
});
