import { useEffect, useState } from "react";
import { formatJst, formatUtc } from "../lib/timeFormat";
import { Status, type StatusLevel } from "./Status";

export interface StatusBarItem {
  id: string;
  label: string;
  level: StatusLevel;
  text: string;
}

/**
 * 画面上部に常に表示する状態バー。
 * 現在時刻（UTC と JST）と、運用に関わる項目を並べる。
 * 衛星・アラート・次の AOS・最終受信は Phase 4–5 でテレメトリと地上局に接続する。
 * それまでは接続していないことをそのまま表示する。
 */
export function StatusBar({ items }: { items: StatusBarItem[] }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="statusbar" data-testid="statusbar">
      <div className="statusbar-clock">
        <span className="statusbar-label">現在時刻</span>
        <time className="value" data-testid="now-utc" dateTime={now.toISOString()}>
          {formatUtc(now)}
        </time>
        <span className="value secondary" data-testid="now-jst">
          {formatJst(now)}
        </span>
      </div>
      <ul className="statusbar-items">
        {items.map((item) => (
          <li key={item.id} data-testid={`status-${item.id}`}>
            <span className="statusbar-label">{item.label}</span>
            <Status level={item.level} text={item.text} />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** 最終受信から 3 分を超えたら「テレメトリ未更新」とする */
export const TELEMETRY_STALE_MS = 3 * 60 * 1000;

export function lastReceiveItem(lastReceivedAt: Date | undefined, now: Date): StatusBarItem {
  if (!lastReceivedAt || now.getTime() - lastReceivedAt.getTime() > TELEMETRY_STALE_MS) {
    return { id: "last-receive", label: "最終受信", level: "off", text: "テレメトリ未更新" };
  }
  return { id: "last-receive", label: "最終受信", level: "normal", text: formatUtc(lastReceivedAt) };
}
