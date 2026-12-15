// @vitest-environment jsdom
/**
 * Cesium 上の衛星位置が GMAT の計算結果と一致することを確認する。
 *
 * 入力:
 *   - public/data/01-leo.czml   … GMAT の OEM から生成した CZML（make czml で生成）
 *   - gmat/reference/01-leo/*_report.txt … GMAT が出力した緯度・経度・高度
 *
 * Cesium の CzmlDataSource で CZML を読み込み、Cesium の API（SampledPositionProperty の
 * Lagrange 補間 + WGS84 測地変換）で得た緯度・経度・高度を GMAT の値と比較する。
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { CzmlDataSource, type Entity, JulianDate } from "cesium";
import { beforeAll, describe, expect, it } from "vitest";
import { distanceKm, satelliteStateAt } from "./satelliteState";

// vitest は frontend/ をカレントディレクトリとして実行される
const repoRoot = `${resolve(process.cwd(), "..")}/`;
const czmlPath = `${repoRoot}frontend/public/data/01-leo.czml`;
const reportPath = (sat: string) => `${repoRoot}gmat/reference/01-leo/01-leo_${sat}_report.txt`;

interface ReportRow {
  [column: string]: number;
}

function readReport(path: string): ReportRow[] {
  const [header, ...rows] = readFileSync(path, "utf8").trim().split("\n");
  const columns = header.split(",").map((c) => c.split(".").slice(1).join("."));
  return rows.map((line) => {
    const values = line.split(",").map(Number);
    return Object.fromEntries(columns.map((c, i) => [c, values[i]]));
  });
}

const START = JulianDate.fromIso8601("2026-01-01T00:00:00Z");
const atElapsed = (s: number) => JulianDate.addSeconds(START, s, new JulianDate());
const wrap180 = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180;

describe.skipIf(!existsSync(czmlPath))("01-leo CZML in Cesium vs GMAT", () => {
  let entities: Map<string, Entity>;

  beforeAll(async () => {
    const czml = JSON.parse(readFileSync(czmlPath, "utf8"));
    const source = await CzmlDataSource.load(czml);
    entities = new Map(source.entities.values.map((e) => [e.id, e]));
  });

  it("loads the satellites and clock", () => {
    expect(entities.has("LeoSat")).toBe(true);
    expect(entities.has("LeoSatTwoBody")).toBe(true);
    expect(entities.has("LeoSat/orbit-inertial")).toBe(true);
  });

  for (const sat of ["LeoSat", "LeoSatTwoBody"]) {
    it(`${sat}: latitude/longitude/altitude match GMAT report`, () => {
      const entity = entities.get(sat)!;
      const rows = readReport(reportPath(sat));
      expect(rows.length).toBe(1441);
      for (const row of rows.filter((_, i) => i % 20 === 0)) {
        const state = satelliteStateAt(entity, atElapsed(row["ElapsedSecs"]))!;
        // GMAT は自身の地球楕円体 (Re=6378.1363 km)、Cesium は WGS84 (Re=6378.137 km)
        expect(Math.abs(state.latitudeDeg - row["Earth.Latitude"])).toBeLessThan(1e-5);
        expect(Math.abs(wrap180(state.longitudeDeg - row["Earth.Longitude"]))).toBeLessThan(1e-5);
        expect(Math.abs(state.altitudeKm - row["Earth.Altitude"])).toBeLessThan(0.005); // 5 m
        expect(state.inertialSpeedKmPerS).toBeCloseTo(row["EarthMJ2000Eq.VMAG"], 9);
      }
    });
  }

  it("LeoSatTwoBody: interpolated altitude between samples stays physical", () => {
    // 60 s サンプル間（30 s 時点）でも Lagrange 補間で地心距離は一定 (6878.1363 km)
    const entity = entities.get("LeoSatTwoBody")!;
    for (let k = 0; k < 1440; k += 37) {
      const state = satelliteStateAt(entity, atElapsed(k * 60 + 30))!;
      const radiusKm =
        Math.hypot(state.positionFixedM.x, state.positionFixedM.y, state.positionFixedM.z) / 1000;
      expect(Math.abs(radiusKm - 6878.1363)).toBeLessThan(0.001);
    }
  });

  it("the two models diverge over 24 hours", () => {
    const a = entities.get("LeoSat")!;
    const b = entities.get("LeoSatTwoBody")!;
    const d0 = distanceKm(
      satelliteStateAt(a, atElapsed(0))!.positionFixedM,
      satelliteStateAt(b, atElapsed(0))!.positionFixedM,
    );
    const d24 = distanceKm(
      satelliteStateAt(a, atElapsed(86400))!.positionFixedM,
      satelliteStateAt(b, atElapsed(86400))!.positionFixedM,
    );
    expect(d0).toBeLessThan(1e-6);
    expect(d24).toBeGreaterThan(900); // 約 980 km（Phase 1 の結果）
  });
});
