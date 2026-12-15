/**
 * 画面の時刻表記: `2026-11-16 09:30:00 UTC`（24 時間制、ゼロ埋め）。
 * 日時の入力も同じ表記のテキストで受け付ける。
 */

const JST_OFFSET_MS = 9 * 3600 * 1000;

function pad(n: number, width = 2): string {
  return String(n).padStart(width, "0");
}

function formatParts(d: Date): string {
  return (
    `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ` +
    `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`
  );
}

/** `YYYY-MM-DD HH:MM:SS UTC`（秒未満は切り捨て） */
export function formatUtc(d: Date): string {
  return `${formatParts(d)} UTC`;
}

/** `YYYY-MM-DD HH:MM:SS JST` */
export function formatJst(d: Date): string {
  return `${formatParts(new Date(d.getTime() + JST_OFFSET_MS))} JST`;
}

/** 入力欄の初期値用。`YYYY-MM-DD HH:MM:SS`（UTC、末尾の UTC なし） */
export function formatUtcInput(d: Date): string {
  return formatParts(d);
}

const INPUT_PATTERN = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})(?: UTC)?$/;

/** `YYYY-MM-DD HH:MM:SS`（末尾の ` UTC` は任意）を UTC として読む。読めなければ undefined。 */
export function parseUtc(text: string): Date | undefined {
  const m = INPUT_PATTERN.exec(text.trim());
  if (!m) return undefined;
  const [year, month, day, hour, minute, second] = m.slice(1).map(Number);
  if (month < 1 || month > 12 || hour > 23 || minute > 59 || second > 59) return undefined;
  const d = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  // 2026-02-30 のような存在しない日付を弾く
  if (d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return undefined;
  return d;
}

/** 経過時間 `HH:MM:SS`（24 時間を超えても時をそのまま数える） */
export function formatElapsed(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}
