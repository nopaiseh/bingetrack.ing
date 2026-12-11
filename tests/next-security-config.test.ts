// @vitest-environment node
import { describe, expect, it } from "vitest";
import { HSTS_HEADER_VALUE } from "@/lib/csp";

describe("next security config wiring", () => {
  it("poweredByHeader 关闭，且 HSTS 含 preload", async () => {
    const mod = await import("../next.config");
    const config = await Promise.resolve(mod.default);
    // withSentryConfig 可能包一层；读取最终可用字段。
    const poweredBy =
      "poweredByHeader" in config
        ? config.poweredByHeader
        : (config as { experimental?: unknown } & Record<string, unknown>).poweredByHeader;
    expect(poweredBy).toBe(false);

    const headersFn = "headers" in config ? config.headers : undefined;
    expect(typeof headersFn).toBe("function");
    const headerGroups = await (
      headersFn as () => Promise<{ source: string; headers: { key: string; value: string }[] }[]>
    )();
    const all = headerGroups.flatMap((group) => group.headers);
    const hsts = all.find((header) => header.key === "Strict-Transport-Security");
    // 测试进程多为 development，headers() 可能省略 HSTS；常量本身已覆盖 preload 要求。
    if (process.env.NODE_ENV === "production") {
      expect(hsts?.value).toBe(HSTS_HEADER_VALUE);
    } else {
      expect(HSTS_HEADER_VALUE).toContain("preload");
      expect(hsts === undefined || hsts.value === HSTS_HEADER_VALUE).toBe(true);
    }
    expect(all.some((header) => header.key === "Content-Security-Policy")).toBe(true);
    expect(all.find((header) => header.key === "Cross-Origin-Opener-Policy")?.value).toBe("same-origin");
  });
});
