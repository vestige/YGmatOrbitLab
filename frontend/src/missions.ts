/**
 * 静的 Web 版で選べるミッション。CZML は `make czml` が public/data/ に生成する。
 * Phase 3 以降はバックエンドの GET /api/missions に置き換える。
 */
export interface SatelliteEntry {
  key: string;
  label: string;
  /**
   * Cesium と画面の凡例に使う色の CSS 変数（src/theme.css）。
   * Cesium は宇宙空間と地球画像の上に描くため、テーマに関係なく同じ色を使う。
   */
  colorToken: string;
  model: string;
}

export interface MissionEntry {
  id: string;
  title: string;
  czml: string;
  satellites: SatelliteEntry[];
}

export const MISSIONS: MissionEntry[] = [
  {
    id: "01-leo",
    title: "仮想 LEO 衛星の 24 時間軌道解析",
    czml: "data/01-leo.czml",
    satellites: [
      {
        key: "LeoSat",
        label: "LeoSat",
        colorToken: "--color-canvas-satellite-1",
        model: "JGM-2 4x4 と太陽・月",
      },
      {
        key: "LeoSatTwoBody",
        label: "LeoSatTwoBody",
        colorToken: "--color-canvas-satellite-2",
        model: "二体問題",
      },
    ],
  },
];
