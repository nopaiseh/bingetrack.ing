import { expect, test, type Page, type TestInfo } from "@playwright/test";

const axePath = require.resolve("axe-core/axe.min.js");

const MOVIE_ID = "50000000-0000-4000-8000-000000000001";
const SERIES_ID = "50000000-0000-4000-8000-000000000002";
const SEASON_ID = "50000000-0000-4000-8000-000000000003";

const BOOK_ID = "50000000-0000-4000-8000-000000000010";
const ALBUM_ID = "50000000-0000-4000-8000-000000000020";
const SONG_ID = "50000000-0000-4000-8000-000000000021";
const PERSON_ID = "40000000-0000-4000-8000-000000000005";

const routes = [
  { name: "首页", path: "/" },
  { name: "电影目录", path: "/movies" },
  { name: "电视节目目录", path: "/shows" },
  { name: "图书目录", path: "/books" },
  { name: "专辑目录", path: "/albums" },
  { name: "搜索", path: "/search" },
  { name: "品味分析", path: "/insights" },
  { name: "人物与系列", path: "/insights/connections" },
  { name: "Wrapped", path: "/insights/wrapped" },
  { name: "电影详情", path: `/movies/${MOVIE_ID}` },
  { name: "电视节目详情", path: `/shows/${SERIES_ID}` },
  { name: "季度详情", path: `/shows/${SERIES_ID}/seasons/${SEASON_ID}` },
  { name: "图书详情", path: `/books/${BOOK_ID}` },
  { name: "专辑详情", path: `/albums/${ALBUM_ID}` },
  { name: "歌曲详情", path: `/music/${SONG_ID}` },
  { name: "人物详情", path: `/people/${PERSON_ID}` },
];

type AxeViolation = {
  id: string;
  impact: string | null;
  help: string;
  nodes: Array<{ target: string[] }>;
};

/** 在页面注入 axe 并扫描指定 WCAG A/AA 规则；发现问题时附加报告，返回违规列表。 */
async function scanPage(page: Page, testInfo: TestInfo): Promise<AxeViolation[]> {
  await page.addScriptTag({ path: axePath });
  const results = await page.evaluate(
    /* 在浏览器内运行 axe 的 WCAG 2.0、2.1 和 2.2 AA 相关规则。 */ async () => {
      const axe = (
        window as unknown as Window & {
          axe: {
            run: (context: Document, options: object) => Promise<{ violations: AxeViolation[] }>;
          };
        }
      ).axe;

      return axe.run(document, {
        runOnly: {
          type: "tag",
          values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
        },
      });
    },
  );

  if (results.violations.length > 0) {
    await testInfo.attach("axe-accessibility-results", {
      body: JSON.stringify(results, null, 2),
      contentType: "application/json",
    });
  }

  return results.violations;
}

for (const route of routes) {
  test(
    `${route.name}没有可自动检测的 WCAG A/AA 问题`,
    /* 访问指定路由，等待页面稳定后断言自动无障碍扫描没有违规项。 */ async ({ page }, testInfo) => {
      await page.goto(route.path);
      await page.waitForLoadState("networkidle");
      await expect(page.locator("main")).toBeVisible();

      expect(await scanPage(page, testInfo)).toEqual([]);
    },
  );
}

// 在窄屏和桌面分别测量真实展台及其海报，避免固定宽度撑出横向滚动。
for (const detail of [
  { path: `/movies/${MOVIE_ID}`, ratio: 2 / 3 },
  { path: `/shows/${SERIES_ID}`, ratio: 2 / 3 },
  { path: `/books/${BOOK_ID}`, ratio: 2 / 3 },
  { path: `/albums/${ALBUM_ID}`, ratio: 1 },
  { path: `/music/${SONG_ID}`, ratio: 1 },
]) {
  test(`详情展台在窄屏和桌面无横向溢出：${detail.path}`, async ({ page }, testInfo) => {
    const width = testInfo.project.name === "desktop" ? 1280 : 320;
    await page.setViewportSize({ width, height: 844 });
    await page.goto(detail.path);
    const hero = page.locator(".detail-hero");
    await expect(hero).toBeVisible();
    const cover = hero.locator("[data-poster]");
    await expect(cover).toBeVisible();
    await expect(hero.getByRole("heading", { level: 1 })).toBeVisible();
    const box = await cover.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeCloseTo(width === 1280 ? 160 : 80, 0);
    expect(box!.width / box!.height).toBeCloseTo(detail.ratio, 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

test("圣诞主题的桌面详情页当前栏目符合 WCAG AA 对比度", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "桌面当前栏目链接仅在桌面导航显示");
  // 显式预览，不依赖执行测试时的日期或 Doodle 排期。
  await page.goto(`/movies/${MOVIE_ID}?doodle=christmas`);
  await page.waitForLoadState("networkidle");
  await expect(page.locator("main")).toBeVisible();
  const currentLink = page.locator('.nav-when-desktop a[aria-current="page"]');
  await expect(currentLink).toBeVisible();
  await expect(currentLink).toHaveCSS("color", "rgb(255, 163, 173)");
  expect(await scanPage(page, testInfo)).toEqual([]);
});

// 必须显式预览每种画布，避免只覆盖 CI 当天自动激活的主题。
for (const [doodle, canvas] of [
  ["off", "#0e0a12"],
  ["punch", "#120d0a"],
  ["christmas", "#091410"],
]) {
  test(`分析导航在 ${doodle} 主题下无 WCAG A/AA 违规`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "额外的确定性主题审计在桌面执行");
    await page.goto(`/insights?doodle=${doodle}`);
    await expect
      .poll(() => page.locator("html").evaluate((el) => getComputedStyle(el).getPropertyValue("--canvas").trim()))
      .toBe(canvas);
    await expect(page.getByRole("navigation", { name: "分析页面" }).locator('[aria-current="page"]')).toBeVisible();
    expect(await scanPage(page, testInfo)).toEqual([]);
  });
}

test(
  "键盘用户可以跳到主要内容",
  /* 用 Tab 和 Enter 验证跳到主要内容链接可以获得并转移焦点。 */ async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");

    const skipLink = page.getByRole("link", { name: "跳到主要内容" });
    await expect(skipLink).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#main-content")).toBeFocused();
  },
);

test(
  "紧凑布局底部标签栏可以完全使用键盘操作",
  /* 在紧凑布局中用键盘聚焦底部标签栏的电影入口并跳转，验证当前栏目标记。 */ async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "desktop", "底部标签栏仅在紧凑布局出现");
    await page.goto("/");

    const tabBar = page.getByRole("navigation", { name: "底部导航" });
    const moviesLink = tabBar.getByRole("link", { name: "电影" });
    await moviesLink.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/movies$/);
    await expect(tabBar.getByRole("link", { name: "电影" })).toHaveAttribute("aria-current", "page");
  },
);

test(
  "搜索筛选按钮的 aria-controls 在收起和展开时都指向存在的元素",
  /* 手机控制整块 #search-filter-panel；桌面只控制高级区 #search-filters。目标始终挂在 DOM。 */ async ({ page }) => {
    await page.goto("/search");
    await page.waitForLoadState("networkidle");

    const isNarrow = await page.evaluate(() => window.matchMedia("(max-width: 63.98em)").matches);
    const expectedControlsId = isNarrow ? "search-filter-panel" : "search-filters";
    const controlled = page.locator(`#${expectedControlsId}`);
    const toggle = page.getByRole("button", { name: /^筛选(\s\(\d+\))?$/ });

    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(toggle).toHaveAttribute("aria-controls", expectedControlsId);
    await expect(controlled).toHaveCount(1);
    await expect(controlled).toBeHidden();

    await toggle.click();
    const expanded = page.getByRole("button", { name: "收起筛选" });
    await expect(expanded).toHaveAttribute("aria-expanded", "true");
    await expect(expanded).toHaveAttribute("aria-controls", expectedControlsId);
    await expect(controlled).toBeVisible();

    await expanded.click();
    const collapsedAgain = page.getByRole("button", { name: /^筛选(\s\(\d+\))?$/ });
    await expect(collapsedAgain).toHaveAttribute("aria-expanded", "false");
    await expect(collapsedAgain).toHaveAttribute("aria-controls", expectedControlsId);
    await expect(page.locator(`#${expectedControlsId}`)).toHaveCount(1);
    await expect(controlled).toBeHidden();
  },
);

test(
  "搜索页标题层级连续且首屏海报优先加载",
  /* 验证搜索结果 h1→h2 连续，首张海报 preload + fetchpriority=high，其余首屏 eager，更下方懒加载。 */ async ({
    page,
  }) => {
    await page.goto("/search");
    await page.waitForLoadState("networkidle");

    const headings = page.getByRole("heading");
    const levels = await headings.evaluateAll((nodes) =>
      nodes.map((node) => Number(node.tagName.slice(1))).filter((level) => level >= 1 && level <= 6),
    );
    expect(levels.length).toBeGreaterThan(0);
    expect(levels[0]).toBe(1);
    for (let index = 1; index < levels.length; index += 1) {
      expect(levels[index] - levels[index - 1]).toBeLessThanOrEqual(1);
    }

    const posters = page.locator(".search-media-card img");
    const count = await posters.count();
    test.skip(count === 0, "无带海报的搜索结果时跳过图片优先级断言");

    await expect(posters.first()).toHaveAttribute("fetchpriority", "high");
    if (count > 1) {
      await expect(posters.nth(1)).toHaveAttribute("loading", "eager");
    }

    // Cards past the above-the-fold window defer the img node until near the
    // viewport; assert the deferred marker instead of loading=lazy on a missing img.
    const cards = page.locator(".search-media-card");
    const cardCount = await cards.count();
    if (cardCount > 6) {
      await expect(cards.nth(6).locator("[data-poster-deferred='true']")).toHaveCount(1);
      await expect(cards.nth(6).locator("img")).toHaveCount(0);
    }

    const sizes = await posters.first().getAttribute("sizes");
    expect(sizes ?? "").toMatch(/\d+px/);
    expect(sizes ?? "").not.toMatch(/\dvw\b/);
  },
);

test(
  "电视节目详情页导演链接触控目标足够大",
  /* 验证导演搜索链接至少 24×24 CSS 像素，触控高度接近 44px。 */ async ({ page }) => {
    await page.goto(`/shows/${SERIES_ID}`);
    await page.waitForLoadState("networkidle");

    const director = page.locator('a[href*="creditRole=director"]').first();
    test.skip((await director.count()) === 0, "种子剧集无导演链接时跳过");

    const box = await director.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.height).toBeGreaterThanOrEqual(24);
    expect(box!.width).toBeGreaterThanOrEqual(24);
    expect(box!.height).toBeGreaterThanOrEqual(44);
  },
);
