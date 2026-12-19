import { expect, test } from "@playwright/test";

const movie = "50000000-0000-4000-8000-000000000001";
const series = "50000000-0000-4000-8000-000000000002";
const season = "50000000-0000-4000-8000-000000000003";
const book = "50000000-0000-4000-8000-000000000010";
const album = "50000000-0000-4000-8000-000000000020";
const song = "50000000-0000-4000-8000-000000000021";
const person = "40000000-0000-4000-8000-000000000005";

const routes = [
  "/",
  "/movies",
  "/shows",
  "/albums",
  "/books",
  "/search?type=tv_show",
  "/insights",
  "/insights/connections",
  "/insights/wrapped",
  `/movies/${movie}`,
  `/shows/${series}`,
  `/shows/${series}/seasons/${season}`,
  `/books/${book}`,
  `/albums/${album}`,
  `/music/${song}`,
  `/people/${person}`,
];

const widthsByProject: Record<string, number[]> = {
  phone: [320, 375, 390],
  tablet: [768],
  desktop: [1280, 1920],
};

for (const route of routes) {
  test(`全站响应式验收：${route}`, async ({ page }, testInfo) => {
    const widths = widthsByProject[testInfo.project.name] ?? [];
    test.skip(!widths.length, "仅公开页面视口项目");
    await page.setViewportSize({ width: widths[0], height: 900 });
    const response = await page.goto(route);
    expect(response?.ok(), route).toBe(true);
    await expect(page.locator("main")).toBeVisible();
    // 目录标题可以是 sr-only；仍须实际渲染页面而非错误页面。
    await expect(page.locator("main h1")).toHaveCount(1);
    await page.evaluate(() => document.fonts.ready.then(() => undefined));

    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      await expect
        .poll(
          () =>
            page.evaluate(() => {
              const root = document.documentElement;
              const main = document.querySelector("main")!;
              return Math.max(root.scrollWidth - root.clientWidth, main.scrollWidth - main.clientWidth);
            }),
          { message: `${route} @ ${width}px 不允许页面级横向溢出` },
        )
        .toBeLessThanOrEqual(1);

      if (route.startsWith("/insights")) {
        const nav = page.getByRole("navigation", { name: "分析页面" });
        await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
        for (const link of await nav.getByRole("link").all()) {
          const box = await link.boundingBox();
          expect(box).not.toBeNull();
          expect(box!.height).toBeGreaterThanOrEqual(44);
          expect(box!.x).toBeGreaterThanOrEqual(0);
          expect(box!.x + box!.width).toBeLessThanOrEqual(width);
        }
      }
    }
  });
}

test("首页年份筛选器保持焦点、无结果时不产生无效 ARIA 引用", async ({ page }) => {
  await page.goto("/");
  const input = page.getByRole("combobox", { name: "筛选年份" });
  await input.focus();
  await expect(input).toHaveAttribute("aria-expanded", "true");
  await input.fill("1900");
  await expect(page.getByText("无结果", { exact: true })).toBeVisible();
  await expect(input).not.toHaveAttribute("aria-activedescendant");
  await input.press("Escape");
  await expect(input).toBeFocused();
  await expect(input).toHaveAttribute("aria-expanded", "false");
  await input.press("ArrowDown");
  await expect(input).toHaveAttribute("aria-expanded", "true");
  await input.press("Tab");
  await expect(input).not.toBeFocused();
  await expect(page.getByRole("listbox", { name: "年份" })).toHaveCount(0);
});
