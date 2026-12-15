import { Cartesian3 } from "cesium";
import { describe, expect, it } from "vitest";
import { STAR_NAMES } from "../data/starNames";
import { BRIGHT_STARS, declutterLabels, hiddenByEarth, icrfDirection, starPixelSize } from "./stars";

describe("bright stars", () => {
  it("contains the 173 stars of BSC5 down to V = 3.0", () => {
    expect(BRIGHT_STARS).toHaveLength(173);
    expect(Math.max(...BRIGHT_STARS.map((s) => s.vmag))).toBeLessThanOrEqual(3.0);
    expect(BRIGHT_STARS[0].hr).toBe(2491); // Sirius
  });

  it("names every star brighter than V = 2.0 and Polaris, matching BSC5 designations", () => {
    const byHr = new Map(BRIGHT_STARS.map((s) => [s.hr, s]));
    for (const { hr, bayer } of STAR_NAMES) {
      expect(byHr.get(hr)?.name, `HR ${hr}`).toContain(bayer);
    }
    const named = new Set(STAR_NAMES.map((n) => n.hr));
    const companions = new Set([5460, 4731]); // α Cen B, α Cru B（主星と同じ位置）
    const unnamed = BRIGHT_STARS.filter(
      (s) => s.vmag < 2.0 && !named.has(s.hr) && !companions.has(s.hr),
    );
    expect(unnamed).toEqual([]);
    expect(named.has(424)).toBe(true); // Polaris
    expect(new Set(STAR_NAMES.map((n) => n.name)).size).toBe(STAR_NAMES.length);
  });

  it("maps RA/Dec to ICRF unit vectors", () => {
    const vernalEquinox = icrfDirection(0, 0);
    expect(vernalEquinox.x).toBeCloseTo(1, 12);
    const ra90 = icrfDirection(90, 0);
    expect(ra90.y).toBeCloseTo(1, 12);
    const polaris = BRIGHT_STARS.find((s) => s.hr === 424)!;
    const p = icrfDirection(polaris.raDeg, polaris.decDeg);
    expect(Cartesian3.magnitude(p)).toBeCloseTo(1, 12);
    expect(p.z).toBeGreaterThan(0.9998); // 天の北極から約 0.74°
  });

  it("hides labels that overlap a higher-priority label", () => {
    const box = (left: number, top: number) => ({ left, top, right: left + 100, bottom: top + 24 });
    expect(
      declutterLabels([box(0, 0), box(50, 10), box(200, 0), undefined, box(0, 30)]),
    ).toEqual([true, false, true, false, true]);
  });

  it("detects directions blocked by the Earth", () => {
    const camera = new Cartesian3(2.0e7, 0, 0);
    const R = 6.4e6;
    expect(hiddenByEarth(camera, new Cartesian3(-1, 0, 0), R)).toBe(true); // 地球の方向
    expect(hiddenByEarth(camera, new Cartesian3(1, 0, 0), R)).toBe(false); // 反対側
    expect(hiddenByEarth(camera, new Cartesian3(0, 1, 0), R)).toBe(false); // 横
    expect(hiddenByEarth(camera, Cartesian3.normalize(new Cartesian3(-1, 0.3, 0), new Cartesian3()), R)).toBe(true);
    expect(hiddenByEarth(camera, Cartesian3.normalize(new Cartesian3(-1, 0.4, 0), new Cartesian3()), R)).toBe(false);
  });

  it("draws brighter stars larger, and every star at least 3 px", () => {
    expect(starPixelSize(-1.46)).toBeGreaterThan(starPixelSize(0));
    expect(starPixelSize(0)).toBeGreaterThan(starPixelSize(2));
    expect(starPixelSize(3)).toBe(3);
  });
});
