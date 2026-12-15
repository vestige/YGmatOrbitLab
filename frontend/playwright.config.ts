import { defineConfig } from "@playwright/test";

/**
 * 画面ルールの e2e テスト。
 * ビルド済みの静的 Web 版（make frontend-build）を vite preview で配信して確かめる。
 * ブラウザはダウンロードせず、インストール済みの Google Chrome を使う。
 */
const port = 4174;

export default defineConfig({
  testDir: "e2e",
  outputDir: "test-results",
  timeout: 60_000,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${port}/`,
    channel: "chrome",
    viewport: { width: 1920, height: 1080 },
  },
  webServer: {
    command: `npx vite preview --port ${port} --strictPort`,
    url: `http://localhost:${port}/`,
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
