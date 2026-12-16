import { expect, type Page, test } from "@playwright/test";
import { mockApi } from "./mockApi";

/**
 * 画面ルール（文字の大きさ、状態の表示、時刻の表記、ボタンなど）を実際の画面で確かめる。
 * 2 つの画面（軌道表示・解析の実行）を、1920x1080 と 1440x900、ダークとライトの 4 通りで
 * 同じ検査にかけ、確認用の画像を残す。解析の実行の画面は API を差し替えて表示する（mockApi.ts）。
 */

const UTC = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} UTC$/;
const JST = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} JST$/;

const VIEWPORTS = [
  { width: 1920, height: 1080 },
  { width: 1440, height: 900 },
];
const THEMES = ["dark", "light"] as const;

async function openReady(page: Page, theme: (typeof THEMES)[number]) {
  await page.goto(`./?theme=${theme}`);
  await expect(page.getByTestId("status-ephemeris")).toContainText("読み込み済み", {
    timeout: 30_000,
  });
  await expect(page.getByTestId("sim-time")).toHaveText(UTC);
}

async function openRuns(page: Page, theme: (typeof THEMES)[number]) {
  await mockApi(page);
  await page.goto(`./?theme=${theme}#/runs`);
  await expect(page.getByTestId("run-aaaaaaaaaaaa")).toBeVisible();
  await expect(page.locator("#field-epoch_utc")).toHaveValue("2026-01-01 00:00:00");
}

const SCREENS = [
  { name: "orbit", open: openReady },
  { name: "runs", open: openRuns },
] as const;

for (const screen of SCREENS) for (const viewport of VIEWPORTS) {
  for (const theme of THEMES) {
    test.describe(`${screen.name} ${viewport.width}x${viewport.height} ${theme}`, () => {
      test.use({ viewport });

      test("画面ルールを満たす", async ({ page }) => {
        await screen.open(page, theme);
        await expect(page.locator("html")).toHaveClass(new RegExp(`theme-${theme}`));

        // 状態バーが画面の最上部にあり、現在時刻を UTC と JST で表示する
        const bar = page.getByTestId("statusbar");
        const box = await bar.boundingBox();
        expect(box?.y).toBe(0);
        await expect(page.getByTestId("now-utc")).toHaveText(UTC);
        await expect(page.getByTestId("now-jst")).toHaveText(JST);
        for (const id of ["satellite", "alerts", "next-aos", "last-receive"]) {
          await expect(page.getByTestId(`status-${id}`)).toBeVisible();
        }
        await expect(page.getByTestId("status-last-receive")).toContainText("テレメトリ未更新");

        // 14px 未満の文字がない
        const small = await page.evaluate(() => {
          const found: string[] = [];
          const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            const text = node.textContent?.trim();
            const el = node.parentElement;
            if (!text || !el) continue;
            const style = getComputedStyle(el);
            if (style.display === "none" || style.visibility === "hidden") continue;
            if (el.getClientRects().length === 0) continue;
            const size = Number.parseFloat(style.fontSize);
            if (size < 14) found.push(`${size}px: ${text.slice(0, 40)}`);
          }
          return found;
        });
        expect(small).toEqual([]);

        // ボタン: 記号だけにしない、枠か塗りがある、末尾に「…」を付けない
        const buttons = await page.evaluate(() =>
          [...document.querySelectorAll("button")].map((b) => {
            const style = getComputedStyle(b);
            return {
              text: b.textContent?.trim() ?? "",
              ariaLabel: b.getAttribute("aria-label") ?? "",
              border: Number.parseFloat(style.borderTopWidth),
              background: style.backgroundColor,
            };
          }),
        );
        expect(buttons.length).toBeGreaterThan(0);
        for (const b of buttons) {
          const hasWords = /[\p{L}]{2,}/u.test(b.text.replace(/\d/g, "")) || /倍$/.test(b.text);
          const removeException = b.ariaLabel.endsWith("を外す");
          expect(hasWords || removeException, `記号だけのボタン: "${b.text}"`).toBe(true);
          expect(b.border > 0 || b.background !== "rgba(0, 0, 0, 0)", `枠のないボタン: ${b.text}`).toBe(
            true,
          );
          expect(b.text, "末尾の「…」").not.toMatch(/(…|\.\.\.)$/);
        }
        // 主ボタンは 1 画面に 1 つ
        await expect(page.locator(".button.primary")).toHaveCount(1);

        // 状態表示は記号と文字の組で、文字に状態の色を使わない
        const statuses = await page.evaluate(() =>
          [...document.querySelectorAll<HTMLElement>("[data-status]")].map((el) => {
            const level = el.dataset.status ?? "";
            const symbol = el.querySelector("[data-status-symbol]");
            const text = el.querySelector(".status-text");
            const statusColor = getComputedStyle(document.documentElement)
              .getPropertyValue(`--color-status-${level}`)
              .trim();
            const probe = document.createElement("span");
            probe.style.color = statusColor;
            document.body.append(probe);
            const resolved = getComputedStyle(probe).color;
            probe.remove();
            return {
              level,
              hasSymbol: symbol !== null,
              text: text?.textContent?.trim() ?? "",
              textColor: text ? getComputedStyle(text).color : "",
              statusColor: resolved,
            };
          }),
        );
        expect(statuses.length).toBeGreaterThanOrEqual(5);
        for (const s of statuses) {
          expect(s.hasSymbol, `記号のない状態表示: ${s.level}`).toBe(true);
          expect(s.text.length, `文字のない状態表示: ${s.level}`).toBeGreaterThan(0);
          expect(s.textColor, `状態の色の文字: ${s.text}`).not.toBe(s.statusColor);
        }

        // 現在の画面がナビゲーションで強調されている（下線と背景）
        const current = page.locator('nav [aria-current="page"]');
        await expect(current).toHaveCount(1);
        const nav = await current.evaluate((el) => {
          const style = getComputedStyle(el);
          return { decoration: style.textDecorationLine, background: style.backgroundColor };
        });
        expect(nav.decoration).toContain("underline");
        expect(nav.background).not.toBe("rgba(0, 0, 0, 0)");

        // 日時の入力はブラウザの日付入力を使わず、24 時間表記のテキスト
        await expect(
          page.locator('input[type="date"], input[type="datetime-local"], input[type="time"]'),
        ).toHaveCount(0);
        const datetime = page.locator("input[data-datetime]");
        await expect(datetime).toHaveAttribute("type", "text");
        await expect(datetime).toHaveValue(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);

        // 確認用の画像
        await page.screenshot({
          path: `test-results/screens/${screen.name}-${viewport.width}x${viewport.height}-${theme}.png`,
        });
      });
    });
  }
}

test("時刻を入力して移動でき、誤った入力には次の行動を示す", async ({ page }) => {
  await openReady(page, "dark");
  const input = page.locator("#jump-time");

  await input.fill("2026-01-01 12:00:00");
  await page.getByRole("button", { name: "この時刻へ移動" }).click();
  await expect(page.getByTestId("sim-time")).toHaveText("2026-01-01 12:00:00 UTC");

  await input.fill("2026/01/01 12:00");
  await page.getByRole("button", { name: "この時刻へ移動" }).click();
  await expect(page.getByRole("alert")).toContainText("2026-01-01 12:00:00 の形で入力してください");
});

test("テーマを切り替えられる", async ({ page }) => {
  await openReady(page, "dark");
  await page.getByRole("button", { name: "ライト表示にする" }).click();
  await expect(page.locator("html")).toHaveClass(/theme-light/);
  await page.getByRole("button", { name: "ダーク表示にする" }).click();
  await expect(page.locator("html")).toHaveClass(/theme-dark/);
});

test("再生すると時刻が進む", async ({ page }) => {
  await openReady(page, "dark");
  const before = await page.getByTestId("sim-time").textContent();
  await page.getByRole("button", { name: "1800 倍" }).click();
  await page.getByRole("button", { name: "再生" }).click();
  await expect(page.getByTestId("sim-time")).not.toHaveText(before ?? "", { timeout: 10_000 });
  await page.getByRole("button", { name: "停止" }).click();
});

test("3 等星までの星を ON/OFF できる", async ({ page }) => {
  await openReady(page, "dark");
  const toggle = page.getByTestId("toggle-stars");
  await expect(toggle).toBeChecked();
  await page.waitForTimeout(500);
  const viewer = page.locator(".viewer canvas");
  const withStars = await viewer.screenshot();
  await toggle.uncheck();
  await page.waitForTimeout(500);
  const withoutStars = await viewer.screenshot();
  expect(withStars.equals(withoutStars)).toBe(false);
  await toggle.check();
  await expect(toggle).toBeChecked();
});

test("星の名前を ON/OFF でき、星を消すと名前も選べなくなる", async ({ page }) => {
  await openReady(page, "dark");
  const names = page.getByTestId("toggle-star-names");
  await expect(names).toBeChecked();
  await page.waitForTimeout(500);
  const viewer = page.locator(".viewer canvas");
  const withNames = await viewer.screenshot();
  await names.uncheck();
  await page.waitForTimeout(500);
  expect(withNames.equals(await viewer.screenshot())).toBe(false);
  await names.check();
  await page.getByTestId("toggle-stars").uncheck();
  await expect(names).toBeDisabled();
});
