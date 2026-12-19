import { expect, test } from "@playwright/test";

test("媒体全景图表在窄屏和桌面保持可读并与年份筛选一致", async ({ page }, testInfo) => {
  const width = testInfo.project.name === "desktop" ? 1280 : testInfo.project.name === "tablet" ? 768 : 320;
  await page.setViewportSize({ width, height: 900 });
  await page.goto("/");
  await page.waitForLoadState("networkidle");

  const charts = page.locator(".dashboard-insights");
  const runtime = page.getByRole("region", { name: "影视片长 · 发行年份分布" });
  const ratings = page.getByRole("region", { name: "平均评分对比" });
  await expect(runtime).toBeVisible();
  await expect(ratings).toBeVisible();
  await expect(runtime).toContainText("全时段");
  await expect(runtime).not.toContainText("并非观看日期");
  const activity = page.getByRole("region", { name: "完成记录" });
  await expect(activity).toContainText("已听歌曲时长");
  await expect(activity).toContainText("已读书籍");
  // e2e_seed.sql 的已读图书具有 416 页，验证真实 PostgREST 关系查询。
  await expect(activity).toContainText("416 页");
  await expect(activity).not.toContainText("不含音乐与阅读");
  await expect(ratings).toContainText("歌曲");
  await expect(ratings).not.toContainText("专辑");
  const ring = page.locator(".dashboard-completion-ring").first();
  await ring.scrollIntoViewIfNeeded();
  await expect(ring).toBeVisible();
  await expect(ring).toHaveCSS("mask-image", /radial-gradient/);
  await charts.scrollIntoViewIfNeeded();
  const boxes = await charts.locator("section").evaluateAll((nodes) =>
    nodes.map((node) => {
      const bounds = node.getBoundingClientRect();
      return { left: bounds.left, right: bounds.right, width: node.clientWidth, scrollWidth: node.scrollWidth };
    }),
  );
  expect(boxes).toHaveLength(3);
  for (const box of boxes) {
    expect(box.left).toBeGreaterThanOrEqual(0);
    expect(box.right).toBeLessThanOrEqual(width);
    expect(box.scrollWidth).toBeLessThanOrEqual(box.width);
  }

  await page.goto("/?year=2024");
  await expect(runtime).toContainText("2024 年");
  await expect(ratings).toContainText("2024 年");
  await expect(activity).toContainText("2024 年");
  await expect(runtime.locator(".dashboard-chart-row[data-selected=true]")).toHaveCount(1);
  await expect(activity).not.toContainText("416 页");

  await page.getByRole("tab", { name: "电影", exact: true }).click();
  await expect(charts).toHaveCount(0);
  await expect(page.getByRole("region", { name: "收录作品分布" })).toBeVisible();
});
