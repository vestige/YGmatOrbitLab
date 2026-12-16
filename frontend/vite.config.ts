import { readFileSync } from "node:fs";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";
import { viteStaticCopy } from "vite-plugin-static-copy";

// CesiumJS の静的ファイル (Workers / Assets / Widgets / ThirdParty) をコピーする構成は
// 公式の cesium-vite-example (https://github.com/CesiumGS/cesium-vite-example) に倣う。
const cesiumSource = "node_modules/cesium/Build/Cesium";
const cesiumBaseUrl = "cesiumStatic";

// vite-plugin-static-copy v4 は元のパス構造を保つため、node_modules/cesium/Build/Cesium の 4 階層を除く。
// GitHub Pages ではリポジトリ名のサブパスで配信されるため、BASE_PATH で切り替える。
const base = process.env.BASE_PATH ?? "/";

/** リポジトリ直下の LICENSE と THIRD_PARTY_NOTICES.md を公開物の licenses/ に含める */
function projectLicenses(): Plugin {
  return {
    name: "project-licenses",
    apply: "build",
    generateBundle() {
      for (const [from, to] of [
        ["../LICENSE", "licenses/LICENSE.txt"],
        ["../THIRD_PARTY_NOTICES.md", "licenses/THIRD_PARTY_NOTICES.md"],
      ]) {
        this.emitFile({ type: "asset", fileName: to, source: readFileSync(from) });
      }
    },
  };
}

export default defineConfig({
  base,
  define: {
    CESIUM_BASE_URL: JSON.stringify(`${base}${cesiumBaseUrl}`),
  },
  plugins: [
    react(),
    projectLicenses(),
    viteStaticCopy({
      targets: [
        { src: `${cesiumSource}/ThirdParty`, dest: cesiumBaseUrl, rename: { stripBase: 4 } },
        { src: `${cesiumSource}/Workers`, dest: cesiumBaseUrl, rename: { stripBase: 4 } },
        { src: `${cesiumSource}/Assets`, dest: cesiumBaseUrl, rename: { stripBase: 4 } },
        { src: `${cesiumSource}/Widgets`, dest: cesiumBaseUrl, rename: { stripBase: 4 } },
        // 公開物にライセンス表記を同梱する（THIRD_PARTY_NOTICES.md §4）
        { src: "node_modules/cesium/LICENSE.md", dest: "licenses", rename: { stripBase: true, name: "cesium-LICENSE.md" } },
        {
          src: "node_modules/@fontsource/noto-sans-jp/LICENSE",
          dest: "licenses",
          rename: { stripBase: true, name: "noto-sans-jp-OFL.txt" },
        },
        { src: "node_modules/react/LICENSE", dest: "licenses", rename: { stripBase: true, name: "react-LICENSE.txt" } },
        { src: "node_modules/react-dom/LICENSE", dest: "licenses", rename: { stripBase: true, name: "react-dom-LICENSE.txt" } },
      ],
    }),
  ],
  // バックエンド（make backend）への中継。静的 Web 版ではバックエンドがないため使われない
  server: { proxy: { "/api": "http://127.0.0.1:8000" } },
  preview: { proxy: { "/api": "http://127.0.0.1:8000" } },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
