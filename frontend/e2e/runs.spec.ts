import { expect, test } from "@playwright/test";
import { mockApi, mockOffline } from "./mockApi";

/** 解析の実行の画面（Phase 3）。API は mockApi.ts で差し替える。 */

test("バックエンドがないときは、接続できないことと次の行動を示す", async ({ page }) => {
  await mockOffline(page);
  await page.goto("./#/runs");
  await expect(page.getByRole("alert")).toContainText("make backend で起動してから再読み込み");
  await expect(page.getByRole("button", { name: "再読み込み" })).toBeVisible();
  await expect(page.getByTestId("status-backend")).toContainText("未接続");
});

test("入力の誤りは項目ごとに表示し、正しい条件は一覧に追加する", async ({ page }) => {
  await mockApi(page);
  await page.goto("./#/runs");
  await expect(page.getByTestId("status-backend")).toContainText("接続中");

  await page.locator("#field-altitude_km").fill("150");
  await page.getByRole("button", { name: "解析を実行する" }).click();
  await expect(page.locator("#error-altitude_km")).toHaveText("200 以上にしてください");
  await expect(page.locator("#field-altitude_km")).toHaveAttribute("aria-invalid", "true");

  await page.locator("#field-label").fill("高度 700 km");
  await page.locator("#field-altitude_km").fill("700");
  await page.getByRole("button", { name: "解析を実行する" }).click();
  const row = page.getByTestId("run-c00000000001");
  await expect(row).toContainText("待機中");
  await expect(row).toContainText("高度 700 km");
  await expect(page.locator("#error-altitude_km")).toHaveCount(0);

  await page.getByRole("button", { name: "01-leo の条件に戻す" }).click();
  await expect(page.locator("#field-altitude_km")).toHaveValue("500");
});

test("失敗した解析は、起きたことと次の行動を表示する", async ({ page }) => {
  await mockApi(page);
  await page.goto("./#/runs");
  const row = page.getByTestId("run-bbbbbbbbbbbb");
  await expect(row).toContainText("失敗");
  await expect(row).toContainText("実行ログを確認し");
  await row.getByRole("button", { name: "実行ログ" }).click();
  await expect(page.getByRole("dialog")).toContainText("Mission run completed.");
  await page.getByRole("button", { name: "閉じる" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("削除は確認ダイアログを挟み、「やめる」で取りやめられる", async ({ page }) => {
  await mockApi(page);
  await page.goto("./#/runs");
  const row = page.getByTestId("run-bbbbbbbbbbbb");

  await row.getByRole("button", { name: "削除" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("元に戻せません");
  const danger = dialog.getByRole("button", { name: "削除する" });
  const background = await danger.evaluate((el) => getComputedStyle(el).backgroundColor);
  const expected = await page.evaluate(() => {
    const probe = document.createElement("span");
    probe.style.color = getComputedStyle(document.documentElement).getPropertyValue("--color-danger");
    document.body.append(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  });
  expect(background).toBe(expected);
  await expect(page.getByRole("button", { name: "キャンセル" })).toHaveCount(0);

  await dialog.getByRole("button", { name: "やめる" }).click();
  await expect(row).toBeVisible();

  await row.getByRole("button", { name: "削除" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "削除する" }).click();
  await expect(row).toHaveCount(0);
});

test("完了した解析を軌道表示で開ける", async ({ page }) => {
  await mockApi(page);
  await page.goto("./#/runs");
  await page.getByTestId("run-aaaaaaaaaaaa").getByRole("link", { name: "軌道表示で開く" }).click();
  await expect(page).toHaveURL(/#\/\?run=aaaaaaaaaaaa$/);
  await expect(page.getByTestId("source-select")).toHaveValue("run:aaaaaaaaaaaa");
  await expect(page.getByTestId("status-ephemeris")).toContainText("読み込み済み", { timeout: 30_000 });
  await expect(page.locator('nav [aria-current="page"]')).toHaveText("軌道表示");
});
