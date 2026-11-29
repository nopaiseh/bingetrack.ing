import { describe, expect, it } from "vitest";
import { realpathSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  assertLocalDbUrl,
  DEFAULT_LOCAL_DB_URL,
  isAllowedLocalDbHost,
  isCliEntrypoint,
  localDbHostname,
  redactLocalDbUrl,
  resolveLocalDbUrl,
  runLocalDbUrlCheck,
} from "../scripts/lib/local-db-url.mjs";

const FAKE_PASSWORD = "s3cret-passw0rd";

function expectNoSecret(message: string) {
  expect(message).not.toContain(FAKE_PASSWORD);
  expect(message).not.toMatch(/postgresql:\/\/[^@\s]+:[^@\s]+@/i);
}

describe("local-db-url", () => {
  it("允许 localhost／127.0.0.1／::1，并大小写折叠", () => {
    expect(isAllowedLocalDbHost("localhost")).toBe(true);
    expect(isAllowedLocalDbHost("LOCALHOST")).toBe(true);
    expect(isAllowedLocalDbHost("127.0.0.1")).toBe(true);
    expect(isAllowedLocalDbHost("::1")).toBe(true);
    expect(isAllowedLocalDbHost("[::1]")).toBe(true);
    expect(assertLocalDbUrl("postgresql://postgres:postgres@127.0.0.1:54322/postgres")).toContain("127.0.0.1");
    expect(assertLocalDbUrl("postgresql://postgres:postgres@localhost:54322/postgres")).toContain("localhost");
    expect(assertLocalDbUrl(`postgresql://u:${FAKE_PASSWORD}@LOCALHOST:54322/postgres`)).toContain("LOCALHOST");
    expect(assertLocalDbUrl("postgresql://postgres:postgres@[::1]:54322/postgres")).toContain("[::1]");
  });

  it("拒绝非本机主机；报错只含主机名、不含密码", () => {
    expect(() =>
      assertLocalDbUrl(`postgresql://postgres:${FAKE_PASSWORD}@db.project.supabase.co:5432/postgres`),
    ).toThrow(/must be local.*got "db\.project\.supabase\.co"/);
    try {
      assertLocalDbUrl(`postgresql://postgres:${FAKE_PASSWORD}@host.docker.internal:54322/postgres`);
      expect.unreachable();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      expect(message).toMatch(/must be local.*got "host\.docker\.internal"/);
      expectNoSecret(message);
    }
  });

  it("拒绝查询串 host／hostaddr 指向外部（参数名大小写不敏感）", () => {
    expect(() =>
      assertLocalDbUrl(`postgresql://u:${FAKE_PASSWORD}@127.0.0.1:54322/postgres?host=evil.example`),
    ).toThrow(/query parameter "host".*got "evil\.example"/);
    expect(() =>
      assertLocalDbUrl(`postgresql://u:${FAKE_PASSWORD}@127.0.0.1:54322/postgres?HOSTADDR=203.0.113.9`),
    ).toThrow(/query parameter "hostaddr".*got "203\.0\.113\.9"/);

    try {
      assertLocalDbUrl(`postgresql://u:${FAKE_PASSWORD}@localhost:54322/db?HoSt=db.remote.example`);
      expect.unreachable();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      expectNoSecret(message);
      expect(message).toMatch(/host/);
    }

    // 覆盖值为本机时仍允许
    expect(assertLocalDbUrl("postgresql://u:p@127.0.0.1:54322/postgres?host=localhost&hostaddr=127.0.0.1")).toContain(
      "127.0.0.1",
    );
  });

  it("非法 URL 或缺少主机时失败，且报错不含原文／密码", () => {
    expect(() => localDbHostname("not-a-url")).toThrow(/not a valid URL/);
    expect(() => assertLocalDbUrl("postgresql:///postgres")).toThrow(/missing a hostname/);
    try {
      assertLocalDbUrl(`not-a-url-with-${FAKE_PASSWORD}`);
      expect.unreachable();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      expect(message).toBe("LOCAL_DB_URL is not a valid URL.");
      expectNoSecret(message);
      expect(message).not.toContain("not-a-url");
    }
  });

  it("redactLocalDbUrl 去掉用户名／密码", () => {
    expect(redactLocalDbUrl(`postgresql://owner:${FAKE_PASSWORD}@127.0.0.1:54322/postgres`)).toBe(
      "postgresql://127.0.0.1:54322/postgres",
    );
    expect(redactLocalDbUrl(`garbage:${FAKE_PASSWORD}`)).toBe("[unparseable LOCAL_DB_URL]");
  });

  it("resolveLocalDbUrl 缺省为本机 Supabase，并校验环境值", () => {
    expect(resolveLocalDbUrl({})).toBe(DEFAULT_LOCAL_DB_URL);
    expect(resolveLocalDbUrl({ LOCAL_DB_URL: "  postgresql://u:p@localhost:54322/postgres  " })).toBe(
      "postgresql://u:p@localhost:54322/postgres",
    );
    expect(() =>
      resolveLocalDbUrl({ LOCAL_DB_URL: `postgresql://u:${FAKE_PASSWORD}@evil.example:5432/postgres` }),
    ).toThrow(/must be local/);
  });

  it("isCliEntrypoint 经 realpath 识别本文件入口，空 argv 为 false", () => {
    const selfPath = path.resolve("scripts/lib/local-db-url.mjs");
    const moduleUrl = pathToFileURL(realpathSync(selfPath)).href;
    expect(isCliEntrypoint(selfPath, moduleUrl)).toBe(true);
    expect(isCliEntrypoint(realpathSync(selfPath), moduleUrl)).toBe(true);
    expect(isCliEntrypoint(undefined, moduleUrl)).toBe(false);
    expect(isCliEntrypoint("/tmp/definitely-not-local-db-url.mjs", moduleUrl)).toBe(false);
  });

  it("CLI 助手成功打印 URL；--redact 打印打码形式；失败写 stderr 并返回 1", () => {
    const logs: unknown[][] = [];
    const errors: unknown[][] = [];
    const io = {
      log: (...args: unknown[]) => logs.push(args),
      error: (...args: unknown[]) => errors.push(args),
    };
    expect(runLocalDbUrlCheck({ LOCAL_DB_URL: "postgresql://u:p@127.0.0.1:54322/postgres" }, io)).toBe(0);
    expect(logs).toEqual([["postgresql://u:p@127.0.0.1:54322/postgres"]]);

    logs.length = 0;
    expect(
      runLocalDbUrlCheck({ LOCAL_DB_URL: `postgresql://u:${FAKE_PASSWORD}@127.0.0.1:54322/postgres` }, io, [
        "--redact",
      ]),
    ).toBe(0);
    expect(logs).toEqual([["postgresql://127.0.0.1:54322/postgres"]]);
    expect(String(logs[0]?.[0])).not.toContain(FAKE_PASSWORD);

    expect(runLocalDbUrlCheck({ LOCAL_DB_URL: `postgresql://u:${FAKE_PASSWORD}@prod.example:5432/postgres` }, io)).toBe(
      1,
    );
    const errMsg = String(errors.at(-1)?.[0]);
    expect(errMsg).toMatch(/must be local/);
    expectNoSecret(errMsg);
  });
});
