import { expect, test } from "@playwright/test";

test("人物与系列分析独立加载，支持媒体切换且窄屏不溢出", async ({ page }, testInfo) => {
  const width = testInfo.project.name === "desktop" ? 1280 : testInfo.project.name === "tablet" ? 768 : 320;
  await page.setViewportSize({ width, height: 900 });
  await page.goto("/insights?type=movie");
  const nav = page.getByRole("navigation", { name: "分析页面" });
  await expect(nav.getByRole("link", { name: "品味分析" })).toHaveAttribute("aria-current", "page");
  await nav.getByRole("link", { name: "人物与系列" }).click();
  await expect(page).toHaveURL(/\/insights\/connections\?type=movie/);
  await expect(nav.getByRole("link", { name: "人物与系列" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("region", { name: "人物偏好" })).toBeVisible();
  await expect(page.getByRole("region", { name: "系列完成进度" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  await page.getByLabel("媒体类型").selectOption("book");
  await page.getByRole("button", { name: "应用筛选" }).click();
  await expect(page).toHaveURL(/type=book/);
  await expect(page.getByRole("heading", { name: "作者", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "导演", exact: true })).toHaveCount(0);
  await nav.getByRole("link", { name: "品味分析" }).click();
  await expect(page).toHaveURL(/\/insights\?type=book/);
});
