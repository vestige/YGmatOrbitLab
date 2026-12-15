import { Color } from "cesium";

/** CSS 変数（src/theme.css）の値を Cesium の Color に解決する。 */
export function tokenColor(name: string, element: Element = document.documentElement): Color {
  const value = getComputedStyle(element).getPropertyValue(name).trim();
  const color = value ? Color.fromCssColorString(value) : undefined;
  if (!color) throw new Error(`CSS 変数 ${name} が定義されていません`);
  return color;
}
