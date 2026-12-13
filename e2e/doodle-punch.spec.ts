import { expect, test } from "@playwright/test";

test.describe("punch memorial doodle", () => {
  test("activates via ?doodle=punch with mark, banner, and warm accent", async ({ page }) => {
    await page.goto("/?doodle=punch");

    const brandLink = page.locator('nav[aria-label="主要导航"] a[href="/"]').first();
    await expect(brandLink.locator('img[src="/doodles/punch/mark-fullbody.svg"]')).toBeVisible();
    await expect(brandLink).toHaveAccessibleName(/bingetrack\.ing/);

    const banner = page.getByRole("region", { name: "站点主题提示" });
    await expect(banner).toBeVisible();
    await expect(banner).toContainText("★ 谨此纪念 Punch（2025–2026）");
    await expect(banner).not.toContainText("愿它怀里永远有抱不完的玩偶");
    await expect(banner.getByRole("link", { name: "了解更多" })).toHaveAttribute("href", "/doodles/punch");

    await expect
      .poll(async () =>
        page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent").trim()),
      )
      .toBe("#E8722B");

    await expect
      .poll(async () =>
        page.evaluate(() => document.documentElement.style.getPropertyValue("--doodle-banner-offset").trim()),
      )
      .not.toBe("");
  });

  test("date window activates punch without a preview query during the memorial week", async ({ page }) => {
    // Window: 2026-12-11 .. 2026-12-19 SGT (exclusive end). Skip outside that week.
    const now = Date.now();
    const start = Date.parse("2026-12-11T00:00:00+08:00");
    const end = Date.parse("2026-12-19T00:00:00+08:00");
    test.skip(now < start || now >= end, "outside punch date window");

    await page.goto("/");
    await expect(page.locator('nav[aria-label="主要导航"] img[src="/doodles/punch/mark-fullbody.svg"]')).toBeVisible();
    await expect(page.getByRole("region", { name: "站点主题提示" })).toBeVisible();
  });

  test("?doodle=off restores the original brand mark", async ({ page }) => {
    await page.goto("/?doodle=off");

    const brandLink = page.locator('nav[aria-label="主要导航"] a[href="/"]').first();
    await expect(brandLink.locator("svg")).toBeVisible();
    await expect(brandLink.locator('img[src="/doodles/punch/mark-fullbody.svg"]')).toHaveCount(0);
    await expect(page.getByRole("region", { name: "站点主题提示" })).toHaveCount(0);
  });

  test("banner does not overlap main page content", async ({ page }) => {
    await page.goto("/movies?doodle=punch");

    const banner = page.getByRole("region", { name: "站点主题提示" });
    await expect(banner).toBeVisible();
    const heading = page.getByRole("heading", { name: "电影", exact: true });
    await expect(heading).toBeVisible();

    const bannerBox = await banner.boundingBox();
    const headingBox = await heading.boundingBox();
    expect(bannerBox).toBeTruthy();
    expect(headingBox).toBeTruthy();
    expect(headingBox!.y).toBeGreaterThanOrEqual(bannerBox!.y + bannerBox!.height - 1);
  });

  test("special page renders the story, hero art, and sources", async ({ page }) => {
    await page.goto("/doodles/punch?doodle=punch");

    await expect(page.getByRole("heading", { level: 1, name: "纪念 Punch" })).toBeVisible();
    await expect(page.getByRole("img", { name: /Punch/ })).toBeVisible();
    await expect(page.getByText("谨以此主题，纪念 Punch，也纪念它怀里那只永远的橙色玩偶。")).toBeVisible();
    await expect(page.getByText("谨以此站短暂的主题", { exact: false })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "来源" })).toBeVisible();

    for (const name of ["BBC", "Associated Press", "The Japan Times", "The Guardian", "読売新聞", "市川市公式動画"]) {
      await expect(page.getByRole("link", { name })).toBeVisible();
    }

    await expect(page.getByRole("link", { name: "BBC" })).toHaveAttribute(
      "href",
      "https://www.bbc.com/news/articles/c3y0x4zqzrplo",
    );
  });
});
