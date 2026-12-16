import { api, type RunRecord } from "./lib/api";
import { formatUtc } from "./lib/timeFormat";

/**
 * 軌道表示で選べるデータ。
 * - コミット済みの参照出力（`make czml` が public/data/ に生成する）。静的 Web 版でも表示できる
 * - バックエンドで完了した解析（Phase 3）。同じテンプレートから作るので衛星の構成は同じ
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
  czmlUrl: string;
  loadErrorMessage: string;
  satellites: SatelliteEntry[];
}

export const TEMPLATE_SATELLITES: SatelliteEntry[] = [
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
];

export const MISSIONS: MissionEntry[] = [
  {
    id: "01-leo",
    title: "01-leo 仮想 LEO 衛星の 24 時間軌道解析",
    czmlUrl: `${import.meta.env.BASE_URL}data/01-leo.czml`,
    loadErrorMessage:
      "01-leo のエフェメリスを読み込めませんでした。make czml を実行してから再読み込みしてください。",
    satellites: TEMPLATE_SATELLITES,
  },
];

export function runTitle(run: RunRecord): string {
  const name = run.label || run.id;
  return `解析 ${name} ${formatUtc(new Date(run.created_at))}`;
}

export function runSource(run: RunRecord): MissionEntry {
  return {
    id: `run:${run.id}`,
    title: runTitle(run),
    czmlUrl: api.runCzmlUrl(run.id),
    loadErrorMessage:
      "解析結果を読み込めませんでした。バックエンドが起動しているかを確かめてから再読み込みしてください。",
    satellites: TEMPLATE_SATELLITES,
  };
}
