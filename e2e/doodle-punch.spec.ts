import { expect, test } from "@playwright/test";

test.describe("punch memorial doodle", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/rest/v1/**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { "content-range": "0-0/0" },
        body: "[]",
      });
    });
    await page.route("**/api/**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ rows: [], total: 0 }),
      });
    });
  });

  test("activates via ?doodle=punch with mark, subtitle link, and warm accent", async ({ page }, testInfo) => {
    test.setTimeout(90_000);
    await page.goto("/?doodle=punch", { waitUntil: "domcontentloaded", timeout: 90_000 });

    const nav = page.locator('nav[aria-label="主要导航"]');
    const brandHome = nav.locator('a[href="/"]:has(img[src="/doodles/punch/mark-fullbody.svg"])');
    await expect(brandHome).toBeVisible();
    await expect(brandHome).toHaveAccessibleName(/bingetrack\.ing/);
    await expect(nav.locator('a[href="/"]').filter({ hasText: /bingetrack/ })).toHaveCount(1);

    const subtitle = nav.getByRole("link", { name: /★\s*RIP PUNCH\s*·\s*了解更多/ });
    await expect(subtitle).toBeVisible();
    await expect(subtitle).toHaveAttribute("href", "/doodles/punch");

    const tabBar = page.getByRole("navigation", { name: "底部导航" });
    if (testInfo.project.name === "desktop") {
      await expect(tabBar).toBeHidden();
      await expect(nav.getByRole("link", { name: "电影" })).toBeVisible();
    } else {
      await expect(tabBar).toBeVisible();
      await expect(nav.getByRole("link", { name: "电影" })).toBeHidden();
    }
    const boxes = await page.evaluate(() => {
      const panel = document.querySelector("nav[aria-label='主要导航'] .surface-panel");
      const home = document.querySelector('nav[aria-label="主要导航"] a[href="/"]');
      const link = document.querySelector('nav[aria-label="主要导航"] a[href="/doodles/punch"]');
      const mark = home?.querySelector('img[src="/doodles/punch/mark-fullbody.svg"]');
      // Wordmark is the 2nd grid child; its visible glyph row is aria-hidden.
      const word = home?.children[1]?.querySelector('[aria-hidden="true"]');
      const text = link?.querySelector("span:last-child");
      const pr = panel?.getBoundingClientRect();
      const mr = mark?.getBoundingClientRect();
      const wr = word?.getBoundingClientRect();
      const sr = link?.getBoundingClientRect();
      const tr = text?.getBoundingClientRect();
      const hr = home?.getBoundingClientRect();
      return {
        wordBottom: wr?.bottom ?? 0,
        homeTop: hr?.top ?? 0,
        homeBottom: hr?.bottom ?? 0,
        subTop: sr?.top ?? 0,
        textBottom: tr?.bottom ?? 0,
        panelBottom: pr?.bottom ?? 0,
        panelTop: pr?.top ?? 0,
        textTop: tr?.top ?? 0,
        markTop: mr?.top ?? 0,
        markBottom: mr?.bottom ?? 0,
        markCenter: mr ? (mr.top + mr.bottom) / 2 : 0,
        lockupCenter: wr && tr ? (wr.top + tr.bottom) / 2 : 0,
      };
    });
    expect(boxes.textTop).toBeGreaterThanOrEqual(boxes.panelTop - 0.5);
    expect(boxes.textBottom).toBeLessThanOrEqual(boxes.panelBottom + 0.5);
    expect(boxes.markTop).toBeGreaterThanOrEqual(boxes.panelTop - 0.5);
    expect(boxes.markBottom).toBeLessThanOrEqual(boxes.panelBottom + 0.5);
    // Home focus ring box must fully enclose the mark (no absolute overflow).
    expect(boxes.markTop).toBeGreaterThanOrEqual(boxes.homeTop - 0.5);
    expect(boxes.markBottom).toBeLessThanOrEqual(boxes.homeBottom + 0.5);
    expect(Math.abs(boxes.markCenter - boxes.lockupCenter)).toBeLessThanOrEqual(2);

    await expect(page.getByRole("region", { name: "站点主题提示" })).toHaveCount(0);
    await expect(nav.locator("a a")).toHaveCount(0);
    await expect(page.locator("footer a a")).toHaveCount(0);

    await expect
      .poll(async () =>
        page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent").trim()),
      )
      .toBe("#E8722B");

    await expect
      .poll(async () =>
        page.evaluate(() => document.documentElement.style.getPropertyValue("--doodle-banner-offset").trim()),
      )
      .toBe("");
  });

  test("date window activates punch without a preview query during the memorial week", async ({ page }) => {
    // Window: 2026-12-11 .. 2026-12-19 SGT (exclusive end). Skip outside that week.
    const now = Date.now();
    const start = Date.parse("2026-12-11T00:00:00+08:00");
    const end = Date.parse("2026-12-19T00:00:00+08:00");
    test.skip(now < start || now >= end, "outside punch date window");
    test.setTimeout(90_000);

    await page.goto("/", { waitUntil: "domcontentloaded", timeout: 90_000 });
    await expect(page.locator('nav[aria-label="主要导航"] img[src="/doodles/punch/mark-fullbody.svg"]')).toBeVisible();
    await expect(page.getByRole("link", { name: /★\s*RIP PUNCH\s*·\s*了解更多/ })).toBeVisible();
    await expect(page.getByRole("region", { name: "站点主题提示" })).toHaveCount(0);
  });

  test("seasonal palettes change the entire canvas and clear on doodle=off", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("bingetrack-theme", "lagoon"));
    for (const [id, canvas, panel, accent, favicon, faviconPng] of [
      [
        "punch",
        "#120d0a",
        "#201612",
        "#E8722B",
        "/doodles/punch/favicon-amber.svg",
        "/doodles/punch/favicon-amber-32.png",
      ],
      [
        "christmas",
        "#091410",
        "#14231c",
        "#FF5A6E",
        "/doodles/christmas/favicon.svg",
        "/doodles/christmas/favicon-32.png",
      ],
      ["off", "#0e0a12", "#16111b", "#ff5c9d", "/icons/favicon-pink.svg", "/icons/favicon-pink-32.png"],
    ]) {
      await page.goto("/?doodle=" + id, { waitUntil: "domcontentloaded" });
      const root = page.locator("html");
      await expect
        .poll(() => root.evaluate((el) => getComputedStyle(el).getPropertyValue("--canvas").trim()))
        .toBe(canvas);
      await expect
        .poll(() => root.evaluate((el) => getComputedStyle(el).getPropertyValue("--surface-panel").trim()))
        .toBe(panel);
      await expect
        .poll(() => root.evaluate((el) => getComputedStyle(el).getPropertyValue("--accent").trim()))
        .toBe(accent);
      // Head tags must survive hydration uniquely, then receive the active theme.
      await expect(root).not.toHaveAttribute("data-doodle-boot");
      await expect(page.locator("#favicon-svg")).toHaveCount(1);
      await expect(page.locator("#favicon-png")).toHaveCount(1);
      await expect(page.locator('meta[name="theme-color"]')).toHaveCount(1);
      await expect(page.locator("#favicon-svg")).toHaveAttribute("href", favicon);
      await expect(page.locator("#favicon-png")).toHaveAttribute("href", faviconPng);
      await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", canvas);
      await expect(page.getByRole("group", { name: "影院氛围主题" })).toHaveCount(0);
      await expect(root).not.toHaveAttribute("data-theme", /.+/);
    }
  });

  test("?doodle=off restores the original brand mark", async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto("/?doodle=off", { waitUntil: "domcontentloaded", timeout: 90_000 });

    const brandLink = page.locator('nav[aria-label="主要导航"] a[href="/"]').first();
    const mark = brandLink.locator("svg");
    await expect(mark).toBeVisible();
    await expect.poll(async () => mark.evaluate((el) => el.getBoundingClientRect().width)).toBeGreaterThanOrEqual(24);
    await expect(brandLink.locator('img[src="/doodles/punch/mark-fullbody.svg"]')).toHaveCount(0);
    await expect(page.getByRole("region", { name: "站点主题提示" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: /RIP PUNCH/ })).toHaveCount(0);
  });

  test("subtitle link fits on one line at 320px without horizontal page scroll", async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 320, height: 720 });
    await page.goto("/?doodle=punch", { waitUntil: "domcontentloaded", timeout: 90_000 });

    const subtitle = page.locator('nav[aria-label="主要导航"]').getByRole("link", {
      name: /★\s*RIP PUNCH\s*·\s*了解更多/,
    });
    await expect(subtitle).toBeVisible();

    const metrics = await subtitle.evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        whiteSpace: style.whiteSpace,
        clientHeight: el.getBoundingClientRect().height,
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      };
    });
    expect(metrics.whiteSpace).toBe("nowrap");
    expect(metrics.clientHeight).toBeGreaterThanOrEqual(24);
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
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
