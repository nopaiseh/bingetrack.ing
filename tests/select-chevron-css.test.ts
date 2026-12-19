import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, test } from "vitest";

const read = (relativePath: string) => readFileSync(resolve(process.cwd(), relativePath), "utf8");

describe("全站 select 自定义箭头（方案 A）", () => {
  test(".surface-control 用 background-color，不覆盖 select 箭头背景图", () => {
    const css = read("app/globals.css");
    const block = css.match(/\.surface-control\s*\{[^}]+\}/)?.[0] ?? "";
    const hover = css.match(/\.surface-control:hover:not\(:disabled\)\s*\{[^}]+\}/)?.[0] ?? "";
    const focus = css.match(/\.surface-control:focus-within,\s*\n\s*\.surface-control:focus\s*\{[^}]+\}/)?.[0] ?? "";

    expect(block).toMatch(/background-color:\s*var\(--control-bg\)/);
    expect(block).not.toMatch(/(?<!-color):\s*var\(--control-bg\)/);
    expect(hover).toMatch(/background-color:\s*var\(--control-bg-hover\)/);
    expect(hover).not.toMatch(/(?<!background-color):\s*var\(--control-bg-hover\)/);
    expect(focus).toMatch(/background-color:\s*var\(--control-bg-focus\)/);
    expect(focus).not.toMatch(/(?<!background-color):\s*var\(--control-bg-focus\)/);
  });

  test("分季紧凑导航与品味筛选不再强制原生箭头，并保留右侧 2.5rem 留白", () => {
    const globals = read("app/globals.css");
    const taste = read("app/insights/taste.css");

    expect(globals).not.toMatch(/\.season-compact-navigation\s+select\s*\{[^}]*appearance:\s*auto/);
    expect(taste).not.toMatch(/\.taste-select\s*\{[^}]*appearance:\s*auto/);
    expect(taste).not.toMatch(/select\.taste-select\s*\{[^}]*appearance:\s*auto/);

    const seasonPadding = [...globals.matchAll(/\.season-compact-navigation\s+select\s*\{[^}]+\}/g)].map(
      (match) => match[0],
    );
    expect(seasonPadding.some((rule) => /padding-right:\s*2\.5rem/.test(rule))).toBe(true);

    const tasteInput = taste.match(/(?<!select)\.taste-select\s*\{[^}]+\}/)?.[0] ?? "";
    expect(tasteInput).not.toMatch(/padding-right:\s*2\.5rem/);

    const tasteSelect = taste.match(/select\.taste-select\s*\{[^}]+\}/)?.[0] ?? "";
    expect(tasteSelect).toMatch(/padding-right:\s*2\.5rem/);
  });

  test("后台 select 的 padding-right 不被 :is() 简写盖掉", () => {
    const css = read("app/(admin)/manage/admin.css");
    const shared = css.match(
      /\.admin-shell\s+:is\(input:not\(\[type="hidden"\]\),\s*textarea,\s*select\)\s*\{[^}]+\}/,
    )?.[0];
    expect(shared).toBeTruthy();
    expect(shared).not.toMatch(/padding\s*:/);

    const inputs = css.match(/\.admin-shell\s+:is\(input:not\(\[type="hidden"\]\),\s*textarea\)\s*\{[^}]+\}/)?.[0];
    expect(inputs).toMatch(/padding:\s*0\.7rem\s+0\.95rem/);

    const select = css.match(/\.admin-shell\s+select\s*\{[^}]+\}/)?.[0] ?? "";
    expect(select).toMatch(/padding:\s*0\.7rem\s+2\.5rem\s+0\.7rem\s+0\.95rem/);
    expect(select).toMatch(/background-image:\s*var\(--select-chevron\)/);
  });
});
