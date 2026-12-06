import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "vitest";

test("reduced-motion 变换复位规则覆盖 active:scale 的 class 与 un-active 写法", () => {
  const css = readFileSync(resolve(process.cwd(), "app/globals.css"), "utf8");
  const block = css.match(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]*?transform:\s*unset[\s\S]*?\}/);
  expect(block?.[0]).toContain('[class*="active:scale"]');
  expect(block?.[0]).toContain('[un-active*="scale"]');
  expect(block?.[0]).toMatch(/transform:\s*unset\s*!important/);
  expect(block?.[0]).toMatch(/scale:\s*none\s*!important/);
});
