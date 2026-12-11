// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { setSession, refreshSession, writeActivityCookie, getAuthServer } = vi.hoisted(() => ({
  setSession: vi.fn(),
  refreshSession: vi.fn(),
  writeActivityCookie: vi.fn(),
  getAuthServer: vi.fn(),
}));

vi.mock("@/lib/auth/server", () => ({ getAuthServer }));
vi.mock("@/lib/auth/activity-store", () => ({ writeActivityCookie }));

import { POST } from "@/app/auth/passkey/route";

function request(body: unknown, origin = "https://www.bingetrack.ing") {
  return new NextRequest("https://www.bingetrack.ing/auth/passkey", {
    method: "POST",
    headers: {
      Origin: origin,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

describe("POST /auth/passkey", () => {
  beforeEach(() => {
    setSession.mockReset();
    refreshSession.mockReset();
    writeActivityCookie.mockReset();
    getAuthServer.mockReset();
    getAuthServer.mockResolvedValue({
      auth: { setSession, refreshSession },
    });
    refreshSession.mockResolvedValue({ data: { session: {} }, error: null });
    writeActivityCookie.mockResolvedValue(true);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("拒绝跨站 Origin", async () => {
    const response = await POST(request({ access_token: "a", refresh_token: "b" }, "https://evil.example"));
    expect(response.status).toBe(403);
    expect(setSession).not.toHaveBeenCalled();
  });

  it("拒绝缺少令牌的请求", async () => {
    expect((await POST(request({}))).status).toBe(400);
    expect((await POST(request({ access_token: "a" }))).status).toBe(400);
    expect(setSession).not.toHaveBeenCalled();
  });

  it("setSession 成功后刷新并写活动 Cookie", async () => {
    setSession.mockResolvedValue({
      data: {
        session: { access_token: "a", refresh_token: "b", user: { id: "owner-1" } },
        user: { id: "owner-1" },
      },
      error: null,
    });

    const response = await POST(request({ access_token: "a", refresh_token: "b" }));
    expect(response.status).toBe(204);
    expect(setSession).toHaveBeenCalledWith({ access_token: "a", refresh_token: "b" });
    expect(refreshSession).toHaveBeenCalledOnce();
    expect(writeActivityCookie).toHaveBeenCalledWith("owner-1");
  });

  it("setSession 失败返回 401", async () => {
    setSession.mockResolvedValue({ data: { session: null, user: null }, error: { message: "bad" } });
    const response = await POST(request({ access_token: "a", refresh_token: "b" }));
    expect(response.status).toBe(401);
    expect(writeActivityCookie).not.toHaveBeenCalled();
  });
});
