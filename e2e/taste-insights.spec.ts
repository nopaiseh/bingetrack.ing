import { expect, test } from "@playwright/test";

test("品味分析显示真实评分分布、筛选年份与媒体类型", async ({ page }, testInfo) => {
  const width = testInfo.project.name === "desktop" ? 1280 : testInfo.project.name === "tablet" ? 768 : 320;
  await page.setViewportSize({ width, height: 900 });
  await page.goto("/");
  await page.getByRole("link", { name: "品味分析" }).click();
  await expect(page).toHaveURL(/\/insights/);
  await expect(page.getByRole("heading", { name: "品味分析", exact: true })).toBeVisible();
  const histogram = page.getByRole("region", { name: "十级评分分布" });
  // e2e fixture has watched movie rating 8.5.
  await expect(histogram.getByText("佳作").locator("..")).toContainText("1");
  await expect(histogram.getByRole("listitem")).toHaveCount(10);
  await expect(page.getByRole("region", { name: "类型偏好" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  await page.getByLabel("发行年份").selectOption("2024");
  await page.getByRole("button", { name: "应用筛选" }).click();
  await expect(page).toHaveURL(/year=2024/);
  await expect(histogram).toBeVisible();
  await expect(page.getByRole("region", { name: "发行年代分析" })).toHaveCount(0);
  await page.getByLabel("媒体类型").selectOption("book");
  await page.getByLabel("发行年份").selectOption("");
  await page.getByRole("button", { name: "应用筛选" }).click();
  await expect(page).toHaveURL(/type=book/);
  await expect(histogram.getByText("神作").locator("..")).toContainText("1");
});
