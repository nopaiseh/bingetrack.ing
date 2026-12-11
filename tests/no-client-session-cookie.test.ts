import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { expect, test } from "vitest";

const ROOT = process.cwd();
const SCAN_DIRS = ["app", "components", "hooks", "lib"];
const CLIENT_MARKERS = [/"use client"/, /document\.cookie/];

function walk(dir: string, out: string[] = []) {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const path = join(dir, name);
    const stat = statSync(path);
    if (stat.isDirectory()) walk(path, out);
    else if (/\.(ts|tsx|js|jsx|mjs)$/.test(name)) out.push(path);
  }
  return out;
}

/** 客户端代码不得再通过 document.cookie 读写 sb- 会话 Cookie。admin-nav 等非会话 Cookie 仍可用。 */
test("client modules do not touch sb- session cookies via document.cookie", () => {
  const offenders: string[] = [];
  for (const dir of SCAN_DIRS) {
    for (const file of walk(join(ROOT, dir))) {
      const source = readFileSync(file, "utf8");
      if (!CLIENT_MARKERS.every((marker) => marker.test(source))) continue;
      if (/document\.cookie[\s\S]{0,200}sb-|sb-[\s\S]{0,200}document\.cookie/.test(source)) {
        offenders.push(relative(ROOT, file));
      }
      if (/document\.cookie[\s\S]{0,120}auth-token|hasSupabaseAuthCookie\s*\(/.test(source)) {
        offenders.push(relative(ROOT, file));
      }
    }
  }
  expect(offenders).toEqual([]);
});

test("browser session client is gone; passkey ceremony never uses createBrowserClient", () => {
  expect(() => readFileSync(join(ROOT, "lib/auth/browser.ts"), "utf8")).toThrow();
  const ceremony = readFileSync(join(ROOT, "lib/auth/passkey-ceremony.ts"), "utf8");
  expect(ceremony).toMatch(/persistSession:\s*false/);
  expect(ceremony).not.toMatch(/createBrowserClient/);
  expect(ceremony).not.toMatch(/document\.cookie/);
  const settings = readFileSync(join(ROOT, "app/(admin)/settings/PasskeySettings.tsx"), "utf8");
  expect(settings).not.toMatch(/getAuthBrowser|createBrowserClient|lib\/auth\/browser/);
});
