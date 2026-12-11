// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getClaims, rpc } = vi.hoisted(() => ({
  getClaims: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock("@/lib/auth/server", () => ({
  getAuthServer: async () => ({ auth: { getClaims }, rpc }),
}));

import { DELETE, GET, HEAD, OPTIONS, POST, PUT } from "@/app/auth/session/route";

describe("GET /auth/session", () => {
  beforeEach(() => {
    getClaims.mockReset();
    rpc.mockReset();
  });

  it("未登录时返回 signedIn/owner 均为 false，且不调用 is_site_owner", async () => {
    getClaims.mockResolvedValue({ data: null, error: new Error("none") });
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.json()).toEqual({ signedIn: false, owner: false });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("已登录非站长时 signedIn 为 true、owner 为 false", async () => {
    getClaims.mockResolvedValue({ data: { claims: { sub: "user-1" } }, error: null });
    rpc.mockResolvedValue({ data: false, error: null });
    const response = await GET();
    expect(await response.json()).toEqual({ signedIn: true, owner: false });
    expect(rpc).toHaveBeenCalledWith("is_site_owner");
  });

  it("站长登录时 signedIn 与 owner 均为 true，响应不含令牌字段", async () => {
    getClaims.mockResolvedValue({
      data: { claims: { sub: "owner-1", email: "owner@example.com", amr: [{ method: "passkey" }] } },
      error: null,
    });
    rpc.mockResolvedValue({ data: true, error: null });
    const response = await GET();
    const body = await response.json();
    expect(body).toEqual({ signedIn: true, owner: true });
    expect(body).not.toHaveProperty("sub");
    expect(body).not.toHaveProperty("email");
    expect(body).not.toHaveProperty("access_token");
    expect(body).not.toHaveProperty("token");
    expect(body).not.toHaveProperty("claims");
    expect(JSON.stringify(body)).not.toContain("owner@example.com");
    expect(JSON.stringify(body)).not.toContain("owner-1");
  });

  it("is_site_owner 出错时仍视为已登录但非站长", async () => {
    getClaims.mockResolvedValue({ data: { claims: { sub: "user-1" } }, error: null });
    rpc.mockResolvedValue({ data: null, error: { message: "rpc" } });
    expect(await (await GET()).json()).toEqual({ signedIn: true, owner: false });
  });

  it("非 GET 返回 405", async () => {
    for (const handler of [POST, PUT, DELETE, HEAD, OPTIONS]) {
      const response = await handler();
      expect(response.status).toBe(405);
      expect(response.headers.get("allow")).toBe("GET");
      expect(response.headers.get("cache-control")).toBe("private, no-store");
    }
    expect(getClaims).not.toHaveBeenCalled();
  });
});
