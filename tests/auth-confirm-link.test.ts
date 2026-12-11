import { afterEach, describe, expect, it, vi } from "vitest";
import { isSameOrigin } from "@/lib/auth/confirm-link";
import {
  buildAgentConfirmUrl,
  hasConfirmCredentials,
  readConfirmHash,
  readConfirmQuery,
  safeConfirmNext,
} from "@/lib/auth/confirm-params";

describe("一次性登录回跳", () => {
  it("只接受精确的 /manage，其余都落到设置页", () => {
    expect(safeConfirmNext("/manage")).toBe("/manage");
    expect(safeConfirmNext("/manage/")).toBe("/settings");
    expect(safeConfirmNext("/manage?next=1")).toBe("/settings");
    expect(safeConfirmNext("//evil.example")).toBe("/settings");
    expect(safeConfirmNext("https://evil.example/manage")).toBe("/settings");
    expect(safeConfirmNext("/settings")).toBe("/settings");
    expect(safeConfirmNext(null)).toBe("/settings");
  });

  it("只取第一个非空值，类型必须是 magiclink 或 invite", () => {
    expect(
      readConfirmQuery({
        token_hash: ["  hash  ", "other"],
        type: ["invite", "magiclink"],
        next: ["/manage", "/settings"],
      }),
    ).toEqual({ ok: true, tokenHash: "hash", type: "invite", next: "/manage" });
    expect(readConfirmQuery({ token_hash: "hash", type: "magiclink", next: "https://evil.example" })).toEqual({
      ok: true,
      tokenHash: "hash",
      type: "magiclink",
      next: "/settings",
    });
    expect(readConfirmQuery({ token_hash: " ", type: "magiclink" })).toEqual({ ok: false });
    expect(readConfirmQuery({ token_hash: "hash", type: "recovery" })).toEqual({ ok: false });
    expect(readConfirmQuery({ token_hash: "hash", type: "MAGICLINK" })).toEqual({ ok: false });
    expect(readConfirmQuery({})).toEqual({ ok: false });
  });

  it("识别查询串是否带有凭证字段", () => {
    expect(hasConfirmCredentials({ token_hash: "x", type: "magiclink" })).toBe(true);
    expect(hasConfirmCredentials({ type: "invite" })).toBe(true);
    expect(hasConfirmCredentials({ token_hash: "x" })).toBe(true);
    expect(hasConfirmCredentials({})).toBe(false);
    expect(hasConfirmCredentials({ token_hash: " ", type: " " })).toBe(false);
  });
});

describe("Agent 一次性登录 fragment", () => {
  it("buildAgentConfirmUrl 把凭证放进 # fragment，不进查询串", () => {
    const url = new URL(buildAgentConfirmUrl("https://bingetrack.ing", "one-time-hash-999"));
    expect(url.pathname).toBe("/auth/confirm");
    expect(url.search).toBe("");
    expect(url.hash).toBe("#token_hash=one-time-hash-999&type=magiclink&next=%2Fmanage");

    const fragment = new URLSearchParams(url.hash.slice(1));
    expect(fragment.get("token_hash")).toBe("one-time-hash-999");
    expect(fragment.get("type")).toBe("magiclink");
    expect(fragment.get("next")).toBe("/manage");
  });

  it("readConfirmHash 解析 fragment，并拒绝绝对/协议相对 next", () => {
    expect(readConfirmHash("#token_hash=abc&type=magiclink&next=%2Fmanage")).toEqual({
      ok: true,
      tokenHash: "abc",
      type: "magiclink",
      next: "/manage",
    });
    expect(readConfirmHash("token_hash=abc&type=invite")).toEqual({
      ok: true,
      tokenHash: "abc",
      type: "invite",
      next: "/settings",
    });
    expect(readConfirmHash("#token_hash=abc&type=magiclink&next=https://evil.example")).toEqual({
      ok: true,
      tokenHash: "abc",
      type: "magiclink",
      next: "/settings",
    });
    expect(readConfirmHash("#token_hash=abc&type=magiclink&next=//evil.example")).toEqual({
      ok: true,
      tokenHash: "abc",
      type: "magiclink",
      next: "/settings",
    });
    expect(readConfirmHash("#")).toEqual({ ok: false });
    expect(readConfirmHash("")).toEqual({ ok: false });
    expect(readConfirmHash("#token_hash=abc&type=signup")).toEqual({ ok: false });
  });
});

describe("isSameOrigin", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("生产环境拒绝 http 来源，即使 x-forwarded-proto 为 http", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    const request = {
      headers: new Headers({
        origin: "http://www.bingetrack.ing",
        host: "www.bingetrack.ing",
        "x-forwarded-proto": "http",
      }),
      nextUrl: { origin: "https://www.bingetrack.ing", protocol: "https:" },
    };
    expect(isSameOrigin(request)).toBe(false);

    const httpsRequest = {
      headers: new Headers({
        origin: "https://www.bingetrack.ing",
        host: "www.bingetrack.ing",
        "x-forwarded-proto": "https",
      }),
      nextUrl: { origin: "https://www.bingetrack.ing", protocol: "https:" },
    };
    expect(isSameOrigin(httpsRequest)).toBe(true);
  });
});
