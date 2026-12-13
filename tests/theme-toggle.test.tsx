import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import ThemeToggle from "@/components/ThemeToggle";

let storage: Map<string, string>;

beforeEach(() => {
  storage = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
    clear: () => storage.clear(),
  });
  document.documentElement.removeAttribute("data-theme");
});

test("renders theme toggle buttons with accessible roles", () => {
  render(<ThemeToggle />);
  expect(screen.getByRole("group", { name: "影院氛围主题" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "切换为极光玫瑰主题" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "切换为深海霓虹主题" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "切换为金色时刻主题" })).toBeInTheDocument();
  expect(screen.getAllByRole("button")).toHaveLength(3);
});

test("switches theme on click and persists to document and localStorage", async () => {
  const user = userEvent.setup();
  render(<ThemeToggle />);

  const lagoonButton = screen.getByRole("button", { name: "切换为深海霓虹主题" });
  await user.click(lagoonButton);

  expect(document.documentElement.getAttribute("data-theme")).toBe("lagoon");
  expect(localStorage.getItem("bingetrack-theme")).toBe("lagoon");
  expect(lagoonButton).toHaveAttribute("aria-pressed", "true");

  const goldenButton = screen.getByRole("button", { name: "切换为金色时刻主题" });
  await user.click(goldenButton);

  expect(document.documentElement.getAttribute("data-theme")).toBe("golden");
  expect(localStorage.getItem("bingetrack-theme")).toBe("golden");
  expect(goldenButton).toHaveAttribute("aria-pressed", "true");

  const defaultButton = screen.getByRole("button", { name: "切换为极光玫瑰主题" });
  await user.click(defaultButton);

  expect(document.documentElement.getAttribute("data-theme")).toBeNull();
  expect(localStorage.getItem("bingetrack-theme")).toBeNull();
  expect(defaultButton).toHaveAttribute("aria-pressed", "true");
});

test("首帧脚本忽略未知主题 id 并保留默认主题", async () => {
  const { THEME_INIT_SCRIPT } = await import("@/lib/themes");
  for (const unknown of ["not-a-theme", "legacy-theme"]) {
    storage.set("bingetrack-theme", unknown);
    new Function(THEME_INIT_SCRIPT)();
    expect(document.documentElement.getAttribute("data-theme")).toBeNull();
  }

  storage.set("bingetrack-theme", "lagoon");
  new Function(THEME_INIT_SCRIPT)();
  expect(document.documentElement.getAttribute("data-theme")).toBe("lagoon");
});

function mountBrandTags() {
  document.head.innerHTML =
    '<meta name="theme-color" content="#0e0a12">' +
    '<link id="favicon-svg" rel="icon" type="image/svg+xml" href="/icons/favicon-pink.svg">' +
    '<link id="favicon-png" rel="icon" type="image/png" href="/icons/favicon-pink-32.png">';
}

const href = (id: string) => document.getElementById(id)?.getAttribute("href");

test("切换主题时标签页图标与状态栏颜色同步更新", async () => {
  mountBrandTags();
  const user = userEvent.setup();
  render(<ThemeToggle />);

  await user.click(screen.getByRole("button", { name: "切换为深海霓虹主题" }));
  expect(href("favicon-svg")).toBe("/icons/favicon-teal.svg");
  expect(href("favicon-png")).toBe("/icons/favicon-teal-32.png");
  expect(document.querySelector('meta[name="theme-color"]')).toHaveAttribute("content", "#02111b");

  await user.click(screen.getByRole("button", { name: "切换为金色时刻主题" }));
  expect(href("favicon-svg")).toBe("/icons/favicon-amber.svg");

  await user.click(screen.getByRole("button", { name: "切换为极光玫瑰主题" }));
  expect(href("favicon-svg")).toBe("/icons/favicon-pink.svg");
  expect(href("favicon-png")).toBe("/icons/favicon-pink-32.png");
});

test("首帧脚本按已保存主题设置标签页图标", async () => {
  const { THEME_INIT_SCRIPT } = await import("@/lib/themes");
  mountBrandTags();
  storage.set("bingetrack-theme", "golden");
  new Function(THEME_INIT_SCRIPT)();
  expect(href("favicon-svg")).toBe("/icons/favicon-amber.svg");
  expect(href("favicon-png")).toBe("/icons/favicon-amber-32.png");
});

test("再点当前主题不会改写已有标签页图标（保留 doodle 覆盖）", async () => {
  mountBrandTags();
  const user = userEvent.setup();
  render(<ThemeToggle />);

  document.getElementById("favicon-svg")?.setAttribute("href", "/doodles/punch/favicon-pink.svg");
  document.getElementById("favicon-png")?.setAttribute("href", "/doodles/punch/favicon-pink-32.png");

  await user.click(screen.getByRole("button", { name: "切换为极光玫瑰主题" }));

  expect(href("favicon-svg")).toBe("/doodles/punch/favicon-pink.svg");
  expect(href("favicon-png")).toBe("/doodles/punch/favicon-pink-32.png");
});
