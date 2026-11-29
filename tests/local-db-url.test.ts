import { describe, expect, it } from "vitest";
import {
  assertLocalDbUrl,
  DEFAULT_LOCAL_DB_URL,
  isAllowedLocalDbHost,
  localDbHostname,
  resolveLocalDbUrl,
  runLocalDbUrlCheck,
} from "../scripts/lib/local-db-url.mjs";

describe("local-db-url", () => {
  it("允许 localhost／127.0.0.1／::1", () => {
    expect(isAllowedLocalDbHost("localhost")).toBe(true);
    expect(isAllowedLocalDbHost("127.0.0.1")).toBe(true);
    expect(isAllowedLocalDbHost("::1")).toBe(true);
    expect(isAllowedLocalDbHost("[::1]")).toBe(true);
    expect(assertLocalDbUrl("postgresql://postgres:postgres@127.0.0.1:54322/postgres")).toContain(
      "127.0.0.1",
    );
    expect(assertLocalDbUrl("postgresql://postgres:postgres@localhost:54322/postgres")).toContain(
      "localhost",
    );
    expect(assertLocalDbUrl("postgresql://postgres:postgres@[::1]:54322/postgres")).toContain("[::1]");
  });

  it("拒绝非本机主机并给出清晰错误", () => {
    expect(() => assertLocalDbUrl("postgresql://postgres:postgres@db.project.supabase.co:5432/postgres")).toThrow(
      /must be local.*got "db\.project\.supabase\.co"/,
    );
    expect(() => assertLocalDbUrl("postgresql://postgres:postgres@host.docker.internal:54322/postgres")).toThrow(
      /must be local.*got "host\.docker\.internal"/,
    );
  });

  it("非法 URL 或缺少主机时失败", () => {
    expect(() => localDbHostname("not-a-url")).toThrow(/not a valid URL/);
    expect(() => assertLocalDbUrl("postgresql:///postgres")).toThrow(/missing a hostname/);
  });

  it("resolveLocalDbUrl 缺省为本机 Supabase，并校验环境值", () => {
    expect(resolveLocalDbUrl({})).toBe(DEFAULT_LOCAL_DB_URL);
    expect(resolveLocalDbUrl({ LOCAL_DB_URL: "  postgresql://u:p@localhost:54322/postgres  " })).toBe(
      "postgresql://u:p@localhost:54322/postgres",
    );
    expect(() => resolveLocalDbUrl({ LOCAL_DB_URL: "postgresql://u:p@evil.example:5432/postgres" })).toThrow(
      /must be local/,
    );
  });

  it("CLI 助手成功打印 URL，失败写 stderr 并返回 1", () => {
    const logs: unknown[][] = [];
    const errors: unknown[][] = [];
    const io = {
      log: (...args: unknown[]) => logs.push(args),
      error: (...args: unknown[]) => errors.push(args),
    };
    expect(runLocalDbUrlCheck({ LOCAL_DB_URL: "postgresql://u:p@127.0.0.1:54322/postgres" }, io)).toBe(0);
    expect(logs).toEqual([["postgresql://u:p@127.0.0.1:54322/postgres"]]);
    expect(runLocalDbUrlCheck({ LOCAL_DB_URL: "postgresql://u:p@prod.example:5432/postgres" }, io)).toBe(1);
    expect(String(errors.at(-1)?.[0])).toMatch(/must be local/);
  });
});
