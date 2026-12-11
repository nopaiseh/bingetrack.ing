import { expect, test, type Page, type Route } from "@playwright/test";

const FAKE_TOKEN_HASH = "e2e-fragment-token-hash-not-real";
const HASH = `#token_hash=${FAKE_TOKEN_HASH}&type=magiclink&next=%2Fmanage`;
/** 公开页：stub 成功后的落点，避免无会话时 /manage 再被踢回首页。 */
const STUB_NEXT = "/search";

/**
 * 拦截同源 POST /auth/confirm（proxy 会改写到 verify），避免打到真实 Supabase。
 * 记录请求体，并回 303 到公开页，只证明 POST 流程被触发。
 */
async function stubConfirmVerify(page: Page, origin: string) {
  const posts: { url: string; body: string }[] = [];

  await page.route("**/auth/confirm**", async (route: Route) => {
    const request = route.request();
    if (request.method() !== "POST") {
      await route.continue();
      return;
    }
    posts.push({ url: request.url(), body: request.postData() ?? "" });
    await route.fulfill({
      status: 303,
      headers: {
        Location: new URL(STUB_NEXT, origin).href,
        "Cache-Control": "private, no-store",
        "X-Robots-Tag": "noindex",
      },
      body: "",
    });
  });

  return posts;
}

/** Fragment 登录：hash 立刻清空、GET 不消耗 token、点击后才 POST 验证（Supabase 已 stub）。 */
test("fragment login link clears hash, does not verify on GET, and POSTs on continue", async ({ page, baseURL }) => {
  const posts = await stubConfirmVerify(page, baseURL!);

  const response = await page.goto(`/auth/confirm${HASH}`);
  expect(response?.ok()).toBe(true);
  expect(response?.headers()["set-cookie"] ?? "").not.toMatch(/auth-token/i);

  // ConfirmFromHash：读完 hash 立刻 replaceState 清掉，token 不留在地址栏。
  await expect.poll(() => new URL(page.url()).hash).toBe("");
  expect(page.url()).not.toContain("token_hash");
  expect(new URL(page.url()).pathname).toBe("/auth/confirm");

  // GET 只渲染确认表单，不触发验证 POST。
  await expect(page.getByRole("button", { name: "Continue / 继续登录" })).toBeVisible();
  expect(posts).toHaveLength(0);

  const form = page.locator("form[action='/auth/confirm']");
  await expect(form).toHaveAttribute("method", "post");
  await expect(form.locator("input[name='token_hash']")).toHaveValue(FAKE_TOKEN_HASH);
  await expect(form.locator("input[name='type']")).toHaveValue("magiclink");
  await expect(form.locator("input[name='next']")).toHaveValue("/manage");

  await page.getByRole("button", { name: "Continue / 继续登录" }).click();

  await expect.poll(() => posts.length).toBe(1);
  expect(posts[0]!.url).toContain("/auth/confirm");
  expect(posts[0]!.body).toContain(`token_hash=${encodeURIComponent(FAKE_TOKEN_HASH)}`);
  expect(posts[0]!.body).toContain("type=magiclink");
  expect(posts[0]!.body).toContain("next=%2Fmanage");

  await expect(page).toHaveURL(/\/search\/?/);
  expect(new URL(page.url()).origin).toBe(new URL(baseURL!).origin);
});
