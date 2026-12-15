/**
 * 状態表示: 6 段階を「記号 + 文字」で示す。
 * 状態の色は記号にだけ使い、文字には使わない。記号は色に頼らず形でも区別できるようにする。
 */

export type StatusLevel = "critical" | "serious" | "caution" | "normal" | "standby" | "off";

export const STATUS_LABEL: Record<StatusLevel, string> = {
  critical: "重大",
  serious: "警告",
  caution: "注意",
  normal: "正常",
  standby: "待機",
  off: "停止",
};

function Shape({ level }: { level: StatusLevel }) {
  const fill = `var(--color-status-${level})`;
  switch (level) {
    case "critical": // 四角
      return <rect x="2" y="2" width="12" height="12" rx="1" fill={fill} />;
    case "serious": // ひし形
      return <polygon points="8,1 15,8 8,15 1,8" fill={fill} />;
    case "caution": // 三角
      return <polygon points="8,1.5 15,14 1,14" fill={fill} />;
    case "normal": // 円
      return <circle cx="8" cy="8" r="6.5" fill={fill} />;
    case "standby": // 中抜きの円
      return <circle cx="8" cy="8" r="5.5" fill="none" stroke={fill} strokeWidth="3" />;
    case "off": // 横棒
      return <rect x="1.5" y="6" width="13" height="4" rx="1" fill={fill} />;
  }
}

export function StatusSymbol({ level }: { level: StatusLevel }) {
  return (
    <svg
      className="status-symbol"
      data-status-symbol={level}
      viewBox="0 0 16 16"
      width="16"
      height="16"
      aria-hidden="true"
    >
      <Shape level={level} />
    </svg>
  );
}

/** 記号と文字の組。text を省くと段階名（正常など）を表示する。 */
export function Status({ level, text }: { level: StatusLevel; text?: string }) {
  return (
    <span className="status" data-status={level}>
      <StatusSymbol level={level} />
      <span className="status-text">{text ?? STATUS_LABEL[level]}</span>
    </span>
  );
}
