// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("app/not-found.tsx", () => {
  it("按请求渲染，以便管理区 nonce CSP 能挂到 404 脚本", () => {
    const source = readFileSync(new URL("../app/not-found.tsx", import.meta.url), "utf8");
    expect(source).toContain('from "next/server"');
    expect(source).toContain("await connection()");
    expect(source).toMatch(/export default async function NotFound/);
  });
});
