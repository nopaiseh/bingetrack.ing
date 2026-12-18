import { expect, test } from "@playwright/test";

test.describe("手机布局 Option A（390×844）", () => {
  test.beforeEach(
    /* 仅在 390px 手机项目断言；平板与桌面跳过。 */ async ({}, testInfo) => {
      test.skip(testInfo.project.name !== "phone", "仅在 390px 手机视口检查 Option A");
    },
  );

  test(
    "搜索页无横向溢出，筛选默认收起，展开后芯片与分类可换行且 ≥40px",
    /* 空搜索页测量 scrollWidth、筛选开关与分类／芯片可见性。 */ async ({ page }) => {
      await page.route(
        "**/api/media**",
        /* 返回空结果，避免依赖真实搜索数据。 */ async (route) => {
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ rows: [], total: 0 }),
          });
        },
      );

      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/search");
      await page.waitForLoadState("networkidle");

      const scrollWidth = await page.evaluate(() => document.scrollingElement?.scrollWidth ?? 0);
      expect(scrollWidth).toBeLessThanOrEqual(390);

      const filterToggle = page.getByRole("button", { name: "筛选" });
      await expect(filterToggle).toBeVisible();
      const toggleBox = await filterToggle.boundingBox();
      expect(toggleBox).not.toBeNull();
      expect(toggleBox!.height).toBeGreaterThanOrEqual(40);

      const panel = page.locator("#search-filter-panel");
      await expect(panel).toHaveAttribute("data-collapsed", "1");
      await expect(panel).toBeHidden();

      const bookTab = page.getByRole("tab", { name: /图书/ });
      await expect(bookTab).toBeVisible();
      const bookBox = await bookTab.boundingBox();
      expect(bookBox).not.toBeNull();
      expect(bookBox!.height).toBeGreaterThanOrEqual(40);
      expect(bookBox!.x + bookBox!.width).toBeLessThanOrEqual(390);

      await filterToggle.click();
      await expect(page.getByRole("button", { name: "收起筛选" })).toBeVisible();
      await expect(panel).toBeVisible();

      // 空搜索可能自动落到歌曲分类，状态文案会变成「已听」；布局断言两种都认。
      const lyricist = page.getByRole("button", { name: "作词" });
      const watched = page.getByRole("button", { name: /^(已看|已听)$/ });
      await expect(lyricist).toBeVisible();
      await expect(watched).toBeVisible();
      for (const chip of [lyricist, watched]) {
        const box = await chip.boundingBox();
        expect(box).not.toBeNull();
        expect(box!.height).toBeGreaterThanOrEqual(40);
        expect(box!.x + box!.width).toBeLessThanOrEqual(390);
      }

      const openScrollWidth = await page.evaluate(() => document.scrollingElement?.scrollWidth ?? 0);
      expect(openScrollWidth).toBeLessThanOrEqual(390);
    },
  );

  test(
    "首页无横向溢出，英雄 CTA 在标签栏与遮罩之上，媒体全景标签 ≥40px 且可见",
    /* 测量首页 scrollWidth、CTA 与遮罩／标签栏间隙、仪表板标签尺寸。 */ async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/");
      await page.waitForLoadState("networkidle");

      const scrollWidth = await page.evaluate(() => document.scrollingElement?.scrollWidth ?? 0);
      expect(scrollWidth).toBeLessThanOrEqual(390);

      const scrim = page.locator(".mobile-tab-scrim");
      await expect(scrim).toBeVisible();
      const scrimBox = await scrim.boundingBox();
      expect(scrimBox).not.toBeNull();
      expect(scrimBox!.height).toBeLessThanOrEqual(90);

      const tabBar = page.getByRole("navigation", { name: "底部导航" });
      const tabBarBox = await tabBar.boundingBox();
      expect(tabBarBox).not.toBeNull();

      // 种子库须有即将上映条目；缺失时失败，避免静默跳过 CTA 守卫。
      const hero = page.getByTestId("upcoming-hero");
      await expect(hero).toBeVisible();
      const cta = hero
        .getByRole("link")
        .filter({ hasText: /查看(本季|影片)/ })
        .first();
      await expect(cta).toBeVisible();
      const ctaBox = await cta.boundingBox();
      expect(ctaBox).not.toBeNull();
      expect(ctaBox!.height).toBeGreaterThanOrEqual(40);
      // 390×844：缩小海报后 CTA 底边应高于标签栏顶边，并留出约 40px 间隙。
      expect(ctaBox!.y + ctaBox!.height).toBeLessThanOrEqual(tabBarBox!.y - 32);
      expect(ctaBox!.y + ctaBox!.height).toBeLessThanOrEqual(scrimBox!.y);

      const dashTabs = page.getByRole("tablist", { name: "仪表板视图" }).getByRole("tab");
      await expect(dashTabs).toHaveCount(5);
      const bookDash = page.getByRole("tab", { name: "图书" });
      await expect(bookDash).toBeVisible();
      const bookDashBox = await bookDash.boundingBox();
      expect(bookDashBox).not.toBeNull();
      expect(bookDashBox!.height).toBeGreaterThanOrEqual(40);
      expect(bookDashBox!.x + bookDashBox!.width).toBeLessThanOrEqual(390);

      for (const index of [0, 1, 2, 3, 4]) {
        const box = await dashTabs.nth(index).boundingBox();
        expect(box).not.toBeNull();
        expect(box!.height).toBeGreaterThanOrEqual(40);
      }
    },
  );
});

test.describe("桌面布局保持不变（1280×800）", () => {
  test(
    "桌面隐藏底部标签栏，搜索筛选人物行常显，媒体全景标签高度与 main 一致",
    /* 1280 视口确认桌面行为未改。 */ async ({ page }, testInfo) => {
      test.skip(testInfo.project.name === "phone", "桌面断言不在手机项目跑");

      await page.setViewportSize({ width: 1280, height: 800 });
      await page.route(
        "**/api/media**",
        /* 返回空结果。 */ async (route) => {
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ rows: [], total: 0 }),
          });
        },
      );

      await page.goto("/search");
      await page.waitForLoadState("networkidle");

      await expect(page.getByRole("navigation", { name: "底部导航" })).toBeHidden();
      const panel = page.locator("#search-filter-panel");
      await expect(panel).toBeVisible();
      await expect(panel).toHaveAttribute("data-collapsed", "1");
      await expect(page.getByRole("group", { name: "人物" })).toBeVisible();
      await expect(page.getByRole("button", { name: "作词" })).toBeVisible();
      await expect(page.getByRole("combobox", { name: "开始年份" })).toHaveCount(0);

      await page.goto("/");
      await page.waitForLoadState("networkidle");
      await expect(page.getByRole("navigation", { name: "底部导航" })).toBeHidden();
      const posterCol = page.locator(".upcoming-hero-poster-col");
      await expect(posterCol).toBeVisible();
      const width = await posterCol.evaluate((el) => getComputedStyle(el).width);
      // 1280px 桌面海报宽 16.5rem = 264px。
      expect(parseFloat(width)).toBeCloseTo(264, 0);

      const dashTab = page.getByRole("tablist", { name: "仪表板视图" }).getByRole("tab").first();
      await expect(dashTab).toBeVisible();
      const dashBox = await dashTab.boundingBox();
      expect(dashBox).not.toBeNull();
      // 桌面不受 max-sm:min-h-10 约束，保持与 main 相同的约 36px 视觉高度。
      expect(dashBox!.height).toBeLessThan(40);
      await expect(dashTab).toHaveClass(/max-sm:min-h-10/);
    },
  );
});
