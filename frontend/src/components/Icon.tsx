/** ボタン用のアイコン。必ず文字と組み合わせて使う（記号だけのボタンは作らない）。 */

export type IconName = "play" | "pause" | "first" | "jump" | "reload" | "sun" | "moon";

const PATHS: Record<IconName, string> = {
  play: "M5 3 L13 8 L5 13 Z",
  pause: "M4 3 H7 V13 H4 Z M9 3 H12 V13 H9 Z",
  first: "M3 3 H5 V13 H3 Z M13 3 L6 8 L13 13 Z",
  jump: "M2 7 H10 V4 L14 8 L10 12 V9 H2 Z",
  reload: "M13 8 A5 5 0 1 1 8 3 V1 L11.5 4 L8 7 V5 A3 3 0 1 0 11 8 Z",
  sun: "M8 4.5 A3.5 3.5 0 1 1 7.99 4.5 Z M7 0.5 H9 V3 H7 Z M7 13 H9 V15.5 H7 Z M0.5 7 H3 V9 H0.5 Z M13 7 H15.5 V9 H13 Z",
  moon: "M10 1.5 A6.5 6.5 0 1 0 14.5 11 A5.5 5.5 0 0 1 10 1.5 Z",
};

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <path d={PATHS[name]} fill="currentColor" />
    </svg>
  );
}
