import { expect, test } from "@playwright/test";

test("Wrapped 发行年份报告支持独立访问、分享链接与响应式布局", async ({ page }, testInfo) => {
  const width = testInfo.project.name === "desktop" ? 1280 : testInfo.project.name === "tablet" ? 768 : 320;
  await page.setViewportSize({ width, height: 900 });
  await page.goto("/insights");
  await page.getByRole("link", { name: /Bingetrack Wrapped/ }).click();
  await expect(page.getByRole("heading", { name: "Bingetrack Wrapped" })).toBeVisible();
  await expect(page.getByRole("region", { name: "收藏概况" })).toBeVisible();
  await expect(page.getByRole("region", { name: "历史最佳榜单" })).toBeVisible();
  await expect(page.getByRole("region", { name: "全时段收藏成就" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  await page.getByLabel("发行年份").selectOption("2024");
  await page.getByRole("button", { name: "应用筛选" }).click();
  await expect(page).toHaveURL(/\/insights\/wrapped\?year=2024/);
  await expect(page.getByRole("region", { name: "2024 年发行作品精选" })).toBeVisible();
  await expect(page.getByRole("region", { name: "历史最佳榜单" })).toBeVisible();
  await expect(page.getByLabel("报告链接")).toHaveValue(/\/insights\/wrapped\?year=2024$/);
  await expect(page.getByText(/不代表该年观看/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
});
