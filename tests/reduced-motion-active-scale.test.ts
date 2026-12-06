import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "vitest";

test("reduced-motion 用单独规则复位 active:scale，只清 scale、不动 translate", () => {
  const css = readFileSync(resolve(process.cwd(), "app/globals.css"), "utf8");
  const mediaIdx = css.search(/@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  expect(mediaIdx).toBeGreaterThanOrEqual(0);

  const rule = css.match(/\[class\*="active:scale"\]\s*,\s*\[un-active\*="scale"\]\s*\{[^}]+\}/);
  expect(rule?.[0]).toMatch(/scale:\s*none\s*!important/);
  expect(rule?.[0]).not.toMatch(/translate\s*:/);
  expect(rule?.[0]).not.toMatch(/transform\s*:/);
  expect(rule?.[0]).not.toMatch(/rotate\s*:/);
  expect(css.indexOf(rule![0])).toBeGreaterThan(mediaIdx);

  const transformGroup = css
    .slice(mediaIdx)
    .match(/\.interactive-card,[\s\S]*?\[un-group-hover\*="translate"\]\s*\{[\s\S]*?transform:\s*unset[\s\S]*?\}/);
  expect(transformGroup?.[0]).toMatch(/transform:\s*unset\s*!important/);
  expect(transformGroup?.[0]).not.toContain('[class*="active:scale"]');
  expect(transformGroup?.[0]).not.toContain('[un-active*="scale"]');
});
