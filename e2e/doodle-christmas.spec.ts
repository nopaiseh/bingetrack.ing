import { expect, test } from "@playwright/test";

test.describe("Christmas decorative surfaces", () => {
  test("applies the seasonal colors on the initial document even with hydration blocked", async ({ page }) => {
    await page.clock.setFixedTime(new Date("2026-12-19T00:00:00+08:00"));
    await page.route("**/_next/static/**", (route) =>
      route.request().resourceType() === "script" ? route.abort() : route.continue(),
    );

    await page.goto("/?doodle=", { waitUntil: "domcontentloaded" });
    const root = page.locator("html");
    // The marker is consumed by the provider, so its presence confirms that
    // the assertion is observing parser-time initialization, not a late effect.
    await expect(root).toHaveAttribute("data-doodle-boot", "christmas");
    await expect(root).toHaveAttribute("data-doodle-decoration", "christmas");
    expect(await root.evaluate((el) => getComputedStyle(el).getPropertyValue("--accent").trim())).toBe("#FF5A6E");
    expect(await page.locator("body").evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(9, 20, 16)");
    // The prepaint script must not alter React-owned head attributes.
    await expect(page.locator("#favicon-svg")).toHaveAttribute("href", "/icons/favicon-pink.svg");
    await expect(page.locator("#favicon-png")).toHaveAttribute("href", "/icons/favicon-pink-32.png");
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#0e0a12");

    await page.goto("/?doodle=off", { waitUntil: "domcontentloaded" });
    await expect(root).toHaveAttribute("data-doodle-boot", "off");
    await expect(root).not.toHaveAttribute("data-doodle-decoration");
    expect(await page.locator("body").evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(14, 10, 18)");

    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(root).toHaveAttribute("data-doodle-boot", "off");
    expect(await root.evaluate((el) => getComputedStyle(el).getPropertyValue("--accent").trim())).toBe("#ff5c9d");
  });

  test("decorates public surfaces, respects reduced motion and never intercepts navigation", async ({
    page,
  }, testInfo) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/?doodle=christmas", { waitUntil: "domcontentloaded" });

    const root = page.locator("html");
    await expect(root).toHaveAttribute("data-doodle-decoration", "christmas");
    const nav = page.locator('[data-doodle-surface="navigation"]');
    const hero = page.locator('[data-doodle-surface="hero"]');
    const dashboard = page.locator('[data-doodle-surface="dashboard"]');
    const footer = page.locator('[data-doodle-surface="footer"]');
    for (const surface of [nav, hero, dashboard, footer]) {
      await expect(surface).toHaveCount(1);
    }
    const computed = await page.evaluate(() => {
      const surface = (key: string) => document.querySelector(`[data-doodle-surface="${key}"]`)!;
      const snow = getComputedStyle(document.body, "::before");
      const lights = getComputedStyle(surface("navigation"), "::after");
      const greenery = getComputedStyle(surface("hero"), "::before");
      return {
        snow: snow.content,
        snowAnimation: snow.animationName,
        snowPointerEvents: snow.pointerEvents,
        lights: lights.backgroundImage,
        lightsPointerEvents: lights.pointerEvents,
        heroArtwork: greenery.backgroundImage,
        heroPointerEvents: greenery.pointerEvents,
        dashboard: getComputedStyle(surface("dashboard")).backgroundImage,
        dashboardArtwork: getComputedStyle(surface("dashboard"), "::before").backgroundImage,
        dashboardPointerEvents: getComputedStyle(surface("dashboard"), "::before").pointerEvents,
      };
    });
    expect(computed.snow).toBe('""');
    expect(computed.snowAnimation).toBe("none");
    expect(computed.snowPointerEvents).toBe("none");
    expect(computed.lights).toContain("radial-gradient");
    expect(computed.lightsPointerEvents).toBe("none");
    expect(computed.heroArtwork).toContain("/doodles/christmas/evergreen.webp");
    expect(computed.heroPointerEvents).toBe("none");
    expect(computed.dashboard).toContain("radial-gradient");
    expect(computed.dashboardArtwork).toContain("/doodles/christmas/evergreen.webp");
    expect(computed.dashboardPointerEvents).toBe("none");

    const art = await page.request.get("/doodles/christmas/evergreen.webp");
    expect(art.ok()).toBe(true);
    expect(art.headers()["content-type"]).toContain("image/webp");
    expect((await art.body()).byteLength).toBeLessThan(64 * 1024);

    const widths =
      testInfo.project.name === "phone" ? [320, 390] : testInfo.project.name === "desktop" ? [1280, 1920] : [768];
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth))
        .toBeLessThanOrEqual(1);
      await nav.getByRole("link", { name: /bingetrack\.ing/ }).click({ trial: true });
      await hero
        .getByRole("link")
        .filter({ hasText: /查看(影片|本季)/ })
        .first()
        .click({ trial: true });
    }

    // Full reload resolves a new preview, removing both the hook and active decorations.
    for (const id of ["off", "punch"]) {
      await page.goto(`/?doodle=${id}`, { waitUntil: "domcontentloaded" });
      await expect
        .poll(() => root.evaluate((el) => getComputedStyle(el).getPropertyValue("--canvas").trim()))
        .toBe(id === "off" ? "#0e0a12" : "#120d0a");
      await expect(root).not.toHaveAttribute("data-doodle-decoration");
      expect(await nav.evaluate((el) => getComputedStyle(el, "::after").content)).toBe("none");
      expect(await page.evaluate(() => getComputedStyle(document.body, "::before").content)).toBe("none");
    }
  });

  test("snow settles automatically instead of running indefinitely", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/?doodle=christmas", { waitUntil: "domcontentloaded" });
    await expect(page.locator("html")).toHaveAttribute("data-doodle-decoration", "christmas");
    const animation = await page.evaluate(() => {
      const style = getComputedStyle(document.body, "::before");
      return {
        name: style.animationName,
        duration: parseFloat(style.animationDuration),
        iterations: style.animationIterationCount,
      };
    });
    expect(animation.name).toBe("christmas-snow-settle");
    expect(animation.duration).toBeGreaterThan(0);
    expect(animation.duration).toBeLessThan(5);
    expect(animation.iterations).toBe("1");

    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect
      .poll(() => page.evaluate(() => getComputedStyle(document.body, "::before").animationName))
      .toBe("none");
    await page.emulateMedia({ forcedColors: "active" });
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.body, "::before").display)).toBe("none");
  });
});
