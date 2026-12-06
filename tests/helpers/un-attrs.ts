import { expect } from "vitest";

/**
 * 断言元素的某个 un-* 属性按空白拆分后「包含」全部给定 token（精确匹配，不会把 h-1 当成 h-11）。
 * 用法：expectUn(el, "un-min", "h-11", "w-0")
 */
export function expectUn(el: Element | null, attr: `un-${string}`, ...tokens: string[]) {
  expect(el, `缺少元素（${attr}）`).not.toBeNull();
  const have = (el!.getAttribute(attr) ?? "").split(/\s+/).filter(Boolean);
  for (const t of tokens) expect(have, `${attr}="${have.join(" ")}" 缺少 ${t}`).toContain(t);
}
