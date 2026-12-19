import { expect, test } from "@playwright/test";

test("紧凑媒体卡的跨年区间与满分保持同一行", async ({ page }, testInfo) => {
  const width = testInfo.project.name === "phone" ? 320 : testInfo.project.name === "tablet" ? 768 : 1280;
  await page.setViewportSize({ width, height: 900 });
  await page.goto("/books");
  const row = page
    .locator(".media-card-meta")
    .filter({ has: page.locator(".media-card-rating") })
    .first();
  await expect(row).toBeVisible();
  // 复用真实卡片及构建后的 CSS，覆盖固定种子中不一定具备的跨年 + 满分组合。
  const geometry = await row.evaluate((element) => {
    const year = element.querySelector<HTMLElement>(".media-card-year")!;
    const rating = element.querySelector<HTMLElement>(".media-card-rating")!;
    year.textContent = "1999–2026";
    rating.querySelectorAll("span")[1].textContent = "10.0";
    const measures = [];
    for (const contentWidth of [114, 140, 220]) {
      (element as HTMLElement).style.width = `${contentWidth}px`;
      const a = year.getBoundingClientRect();
      const b = rating.getBoundingClientRect();
      measures.push({
        width: contentWidth,
        overflow: element.scrollWidth - element.clientWidth,
        clippedYear: year.scrollWidth - year.clientWidth,
        centers: Math.abs((a.top + a.bottom - b.top - b.bottom) / 2),
      });
    }
    return measures;
  });
  for (const item of geometry) {
    expect(item.overflow).toBeLessThanOrEqual(1);
    expect(item.centers).toBeLessThanOrEqual(1);
    if (item.width >= 140) expect(item.clippedYear).toBeLessThanOrEqual(1);
  }
});
