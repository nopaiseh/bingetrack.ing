import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";

/** 匿名访客：会话摘要为未登录，导航栏显示登录。 */
test("匿名时 /auth/session 与导航栏均为未登录", async ({ page, request }) => {
  const response = await request.get("/auth/session");
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"] ?? "").toContain("private");
  expect(response.headers()["cache-control"] ?? "").toContain("no-store");
  expect(await response.json()).toEqual({ signedIn: false, owner: false });

  await page.goto("/");
  await expect(page.getByRole("navigation", { name: "主要导航" }).getByRole("button", { name: "登录" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "主要导航" }).getByRole("button", { name: "退出" })).toHaveCount(0);
});

/** 本地站长登录后导航栏与会话摘要一致；退出后回到未登录。 */
test("登录后导航栏与 /auth/session 同步，退出后恢复", async ({ page }, info) => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const isLocal = url && ["localhost", "127.0.0.1"].includes(new URL(url).hostname);
  test.skip(
    info.project.name !== "desktop" || !isLocal || !secret || !process.env.OWNER_EMAIL,
    "需要本地 Supabase、运维密钥与 OWNER_EMAIL 才能验证已登录导航栏。",
  );

  const db = createClient(url!, secret!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await db.auth.admin.generateLink({
    type: "magiclink",
    email: process.env.OWNER_EMAIL!,
  });
  expect(error).toBeNull();

  await page.goto(
    `/auth/confirm?${new URLSearchParams({ type: "magiclink", token_hash: data.properties!.hashed_token, next: "/manage" })}`,
  );
  await page.getByRole("button", { name: "Continue / 继续登录" }).click();
  await expect(page).toHaveURL(/\/manage/);

  await expect
    .poll(async () => {
      const session = await page.request.get("/auth/session");
      return session.json();
    })
    .toEqual({ signedIn: true, owner: true });

  // HttpOnly 会话 Cookie 对 document.cookie 不可见；Playwright cookie 存储仍能看到属性。
  const cookies = await page.context().cookies();
  const sessionCookies = cookies.filter((cookie) => /^sb-.+-auth-token(?:\.\d+)?$/.test(cookie.name));
  expect(sessionCookies.length).toBeGreaterThan(0);
  for (const cookie of sessionCookies) {
    expect(cookie.httpOnly, cookie.name).toBe(true);
    expect(cookie.sameSite, cookie.name).toBe("Lax");
  }
  const readable = await page.evaluate(() => document.cookie);
  expect(readable).not.toMatch(/sb-[^=]+-auth-token/);

  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "主要导航" });
  await expect(nav.getByRole("button", { name: "退出" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "管理" }).first()).toBeVisible();

  await nav.getByRole("button", { name: "退出" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(nav.getByRole("button", { name: "登录" })).toBeVisible();
  expect(await (await page.request.get("/auth/session")).json()).toEqual({ signedIn: false, owner: false });
});
