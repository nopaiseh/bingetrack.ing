// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const clearBreadcrumbs = vi.fn();
const setLevel = vi.fn();
const setTag = vi.fn();

vi.mock("@sentry/nextjs", () => ({
  captureMessage: vi.fn(),
  withScope: vi.fn(
    (
      callback: (scope: {
        clearBreadcrumbs: typeof clearBreadcrumbs;
        setLevel: typeof setLevel;
        setTag: typeof setTag;
      }) => void,
    ) => {
      callback({ clearBreadcrumbs, setLevel, setTag });
    },
  ),
}));

import * as Sentry from "@sentry/nextjs";
import { sha1HexUtf8 } from "@/lib/auth/hibp-sha1.server";
import {
  assertPasswordAcceptable,
  checkPasswordBreached,
  checkPasswordLocal,
  HIBP_TIMEOUT_MS,
  MAX_PASSWORD_BYTES,
  MAX_PASSWORD_CHARS,
  MIN_PASSWORD_LENGTH,
  PASSWORD_MESSAGES,
  passwordCharCount,
  passwordMessage,
  passwordUtf8ByteLength,
} from "@/lib/auth/password-policy";

const STRONG = "correct horse battery staple!";

function repeatCodePoint(ch: string, n: number): string {
  return ch.repeat(n);
}

describe("password-policy 本地边界", () => {
  it("14 字符太短，15 字符通过长度检查", () => {
    const short14 = "abcdefghijklmno".slice(0, 14); // 14 位但也会命中 sequential；单独测长度用随机串
    const random14 = "xK9mP2vLqR7nWs";
    const random15 = "xK9mP2vLqR7nWsT";
    expect(passwordCharCount(random14)).toBe(14);
    expect(passwordCharCount(random15)).toBe(15);
    expect(checkPasswordLocal(random14).some((i) => i.code === "too_short")).toBe(true);
    expect(checkPasswordLocal(random15).some((i) => i.code === "too_short")).toBe(false);
    expect(short14).toHaveLength(14);
  });

  it("最小长度常量为 15", () => {
    expect(MIN_PASSWORD_LENGTH).toBe(15);
    expect(MAX_PASSWORD_CHARS).toBe(64);
    expect(MAX_PASSWORD_BYTES).toBe(72);
  });

  it("64 字符通过，65 字符 too_long", () => {
    const chars64 = "Aa1!" + "b".repeat(60);
    const chars65 = chars64 + "c";
    expect(passwordCharCount(chars64)).toBe(64);
    expect(passwordCharCount(chars65)).toBe(65);
    expect(checkPasswordLocal(chars64).some((i) => i.code === "too_long")).toBe(false);
    expect(checkPasswordLocal(chars65).map((i) => i.code)).toContain("too_long");
  });

  it("72 字节边界：中文超字节 too_long，字符数仍可 ≤64", () => {
    // 每个汉字 3 字节；24 个汉字 = 72 字节
    const exactly72 = repeatCodePoint("密", 24);
    expect(passwordCharCount(exactly72)).toBe(24);
    expect(passwordUtf8ByteLength(exactly72)).toBe(72);
    expect(checkPasswordLocal(exactly72).some((i) => i.code === "too_long")).toBe(false);

    const over72 = repeatCodePoint("密", 25);
    expect(passwordUtf8ByteLength(over72)).toBe(75);
    expect(passwordCharCount(over72)).toBe(25);
    expect(checkPasswordLocal(over72).map((i) => i.code)).toContain("too_long");
  });

  it("原始 UTF-8 超 72 字节也 too_long（即便 NFKC 后变短）", () => {
    // ﬁ (U+FB01) 原始 3 字节，NFKC → "fi"（2 字节／2 码点）
    const rawOver72 = "ﬁ".repeat(25); // 75 raw bytes；NFKC = 50 chars / 50 bytes
    expect(passwordUtf8ByteLength(rawOver72)).toBe(75);
    expect(passwordCharCount(rawOver72)).toBe(50);
    expect(Buffer.byteLength(rawOver72.normalize("NFKC"), "utf8")).toBe(50);
    expect(checkPasswordLocal(rawOver72).map((i) => i.code)).toContain("too_long");
  });

  it("不 trim、不折叠空格；空格计入长度", () => {
    const withSpaces = "a b c d e f g h i"; // 17 码点含空格
    expect(passwordCharCount(withSpaces)).toBe(17);
    expect(checkPasswordLocal(withSpaces).some((i) => i.code === "too_short")).toBe(false);
  });

  it("NFKC 规范化后再计长度与比对", () => {
    // ﬁ (U+FB01) NFKC → fi，两码点
    const ligatureHeavy = `${"ﬁ".repeat(8)}!`; // 8 ligatures → 16 chars after NFKC + !
    expect(passwordCharCount(ligatureHeavy)).toBe(17);
  });

  it("拒绝全同字符", () => {
    const same = "aaaaaaaaaaaaaaa";
    expect(checkPasswordLocal(same).map((i) => i.code)).toContain("repetitive");
  });

  it("拒绝数字／字母顺序与键盘行（含超过 haystack 旧长度的超长数字串）", () => {
    expect(checkPasswordLocal("123456789012345").map((i) => i.code)).toContain("sequential");
    expect(checkPasswordLocal("abcdefghijklmno").map((i) => i.code)).toContain("sequential");
    expect(checkPasswordLocal("qwertyuiopasdfg").map((i) => i.code)).toContain("sequential");
    // 完整键盘串的反向子串（mnbvcxzlkjhgfdsapoiuytrewq）
    expect(checkPasswordLocal("lkjhgfdsapoiuyt").map((i) => i.code)).toContain("sequential");
    // 41 位连续数字：旧实现 haystack 仅 40 位会漏检
    const longDigits = "01234567890123456789012345678901234567890";
    expect(longDigits).toHaveLength(41);
    expect(checkPasswordLocal(longDigits).map((i) => i.code)).toContain("sequential");
  });

  it("拒绝上下文词：邮箱本地部分、bingetrack、binge", () => {
    expect(checkPasswordLocal("zzbingetrackzz!!", { email: "owner@example.com" }).map((i) => i.code)).toContain(
      "contextual",
    );
    expect(checkPasswordLocal("xxbingexx!!!!aaa", { email: "owner@example.com" }).map((i) => i.code)).toContain(
      "contextual",
    );
    expect(checkPasswordLocal("prefix-owner-suffix!", { email: "owner@example.com" }).map((i) => i.code)).toContain(
      "contextual",
    );
    expect(checkPasswordLocal(STRONG, { email: "owner@example.com" }).some((i) => i.code === "contextual")).toBe(false);
  });

  it("命中本地词表 → common", () => {
    expect(checkPasswordLocal("passwordpassword").map((i) => i.code)).toContain("common");
    expect(checkPasswordLocal("correcthorsebatterystaple").map((i) => i.code)).toContain("common");
  });

  it("强密码本地检查无 issue", () => {
    expect(checkPasswordLocal(STRONG, { email: "owner@example.com" })).toEqual([]);
  });

  it("文案表覆盖全部错误码", () => {
    for (const code of Object.keys(PASSWORD_MESSAGES) as (keyof typeof PASSWORD_MESSAGES)[]) {
      expect(passwordMessage(code).length).toBeGreaterThan(0);
    }
    expect(PASSWORD_MESSAGES.too_short).toContain("15");
    expect(PASSWORD_MESSAGES.breached).toContain("泄露");
  });
});

describe("password-policy HIBP（mock，不出网）", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.mocked(Sentry.captureMessage).mockClear();
    vi.mocked(Sentry.withScope).mockClear();
    clearBreadcrumbs.mockClear();
    setLevel.mockClear();
    setTag.mockClear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("只请求 5 位前缀，且带 Add-Padding: true", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      text: async () => "00AABBCCDDEEFF00112233445566778899AABB:2\n",
    });

    await checkPasswordBreached(STRONG);

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toMatch(/^https:\/\/api\.pwnedpasswords\.com\/range\/[0-9A-F]{5}$/);
    expect(init).toMatchObject({
      method: "GET",
      headers: expect.objectContaining({ "Add-Padding": "true" }),
    });
  });

  it("纯 JS SHA-1 与 NIST／Node 向量一致", () => {
    expect(sha1HexUtf8("")).toBe("da39a3ee5e6b4b0d3255bfef95601890afd80709");
    expect(sha1HexUtf8("abc")).toBe("a9993e364706816aba3e25717850c26c9cd0d89d");
    expect(sha1HexUtf8(STRONG)).toBe("a93d7ceb513c4055ce8f2bbba2861936d2853186");
    expect(sha1HexUtf8("密码")).toBe("c839a8ff17885af0b098662ccc3ac5e3111b3b3b");
  });

  it("后缀命中且 count≥1 → breached", async () => {
    const sha1 = sha1HexUtf8(STRONG).toUpperCase();
    const suffix = sha1.slice(5);
    fetchMock.mockResolvedValue({
      ok: true,
      text: async () => `${suffix}:3\nDEADBEEF0000111122223333444455556666:1\n`,
    });

    expect(await checkPasswordBreached(STRONG)).toBe("breached");
    expect(Sentry.captureMessage).not.toHaveBeenCalled();
  });

  it("未命中 → ok", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      text: async () => "00AABBCCDDEEFF00112233445566778899AABB:2\n",
    });
    expect(await checkPasswordBreached(STRONG)).toBe("ok");
  });

  it("超时／失败 fail-open，并打 password_hibp_unavailable（无密码派生数据）", async () => {
    fetchMock.mockRejectedValue(new Error("network down"));
    expect(await checkPasswordBreached(STRONG)).toBe("unavailable");
    expect(Sentry.withScope).toHaveBeenCalledOnce();
    expect(clearBreadcrumbs).toHaveBeenCalledOnce();
    expect(setLevel).toHaveBeenCalledWith("warning");
    expect(setTag).toHaveBeenCalledWith("code", "password_hibp_unavailable");
    expect(Sentry.captureMessage).toHaveBeenCalledOnce();
    expect(Sentry.captureMessage).toHaveBeenCalledWith("password_hibp_unavailable");
    const payload = JSON.stringify(vi.mocked(Sentry.captureMessage).mock.calls);
    expect(payload).not.toMatch(/horse|battery|staple/i);
    expect(payload).not.toMatch(/pwnedpasswords/i);
    expect(payload).not.toMatch(/\/range\/[0-9A-F]{5}/i);
  });

  it("HTTP 非 2xx 同样 fail-open", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 503, text: async () => "" });
    expect(await checkPasswordBreached(STRONG)).toBe("unavailable");
    expect(clearBreadcrumbs).toHaveBeenCalledOnce();
    expect(Sentry.captureMessage).toHaveBeenCalledWith("password_hibp_unavailable");
  });

  it("assertPasswordAcceptable：本地失败优先于 HIBP", async () => {
    const result = await assertPasswordAcceptable("short");
    expect(result).toEqual({ ok: false, code: "too_short" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("assertPasswordAcceptable：HIBP breached → breached", async () => {
    const sha1 = sha1HexUtf8(STRONG).toUpperCase();
    fetchMock.mockResolvedValue({
      ok: true,
      text: async () => `${sha1.slice(5)}:1\n`,
    });
    await expect(assertPasswordAcceptable(STRONG)).resolves.toEqual({ ok: false, code: "breached" });
  });

  it("assertPasswordAcceptable：HIBP unavailable 仍放行", async () => {
    fetchMock.mockRejectedValue(new DOMException("Aborted", "AbortError"));
    await expect(assertPasswordAcceptable(STRONG)).resolves.toEqual({ ok: true });
  });

  it("assertPasswordAcceptable：全部通过 → ok", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      text: async () => "FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF:1\n",
    });
    await expect(assertPasswordAcceptable(STRONG, { email: "owner@example.com" })).resolves.toEqual({
      ok: true,
    });
  });

  it("HIBP 超时常量与 AbortSignal 接入", async () => {
    expect(HIBP_TIMEOUT_MS).toBe(1500);
    fetchMock.mockImplementation((_url: string, init?: RequestInit) => {
      expect(init?.signal).toBeInstanceOf(AbortSignal);
      return Promise.resolve({
        ok: true,
        text: async () => "",
      });
    });
    await checkPasswordBreached(STRONG);
  });
});
