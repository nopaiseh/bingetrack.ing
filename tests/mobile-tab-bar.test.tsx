import { render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import MobileTabBar from "@/components/MobileTabBar";

const pathname = vi.hoisted(() => ({ value: "/" }));
vi.mock(
  "next/navigation",
  /* 模拟可切换当前路径的 Next.js 导航模块。 */ () => ({
    usePathname: () => pathname.value,
  }),
);

test("渲染六个主要栏目并只标记首页为当前页", () => {
  pathname.value = "/";
  render(<MobileTabBar />);

  const nav = screen.getByRole("navigation", { name: "底部导航" });
  expect(nav).toHaveClass("mobile-tab-bar");
  expect((nav.getAttribute("un-lg") ?? "").split(/\s+/)).toContain("hidden");
  const scrim = document.querySelector(".mobile-tab-scrim");
  expect(scrim).toBeInTheDocument();
  expect((scrim?.getAttribute("un-lg") ?? "").split(/\s+/)).toContain("hidden");
  const links = screen.getAllByRole("link");
  expect(nav).toContainElement(links[0]);
  expect(links.map((link) => link.getAttribute("href"))).toEqual([
    "/",
    "/movies",
    "/shows",
    "/albums",
    "/books",
    "/search",
  ]);
  expect(screen.getByRole("link", { name: "首页" })).toHaveAttribute("aria-current", "page");
  expect(screen.getByRole("link", { name: "电影" })).not.toHaveAttribute("aria-current");
  expect(screen.getByRole("link", { name: "音乐" })).toHaveAttribute("href", "/albums");
  expect(screen.getByRole("link", { name: "图书" })).toHaveAttribute("href", "/books");
  expect(screen.queryByRole("link", { name: "专辑" })).not.toBeInTheDocument();
});

test("底部遮罩高度为 5.5rem（88px）加安全区，不再使用 8.75rem", async () => {
  const { readFileSync } = await import("node:fs");
  const { resolve } = await import("node:path");
  const css = readFileSync(resolve(process.cwd(), "app/globals.css"), "utf8");
  const scrimBlock = css.match(/\.mobile-tab-scrim\s*\{[^}]+\}/);
  expect(scrimBlock?.[0]).toMatch(/height:\s*calc\(env\(safe-area-inset-bottom\)\s*\+\s*5\.5rem\)/);
  expect(scrimBlock?.[0]).not.toMatch(/8\.75rem/);
});

test("详情等子路径按前缀标记所属栏目", () => {
  pathname.value = "/shows/abc";
  render(<MobileTabBar />);

  expect(screen.getByRole("link", { name: "电视" })).toHaveAttribute("aria-current", "page");
  expect(screen.getByRole("link", { name: "首页" })).not.toHaveAttribute("aria-current");
});

test("底部导航链接统一使用 focus-ring", () => {
  pathname.value = "/";
  render(<MobileTabBar />);

  for (const link of screen.getAllByRole("link")) {
    expect(link).toHaveClass("focus-ring");
  }
});

test("预渲染把根路径写成 /index 时仍标记首页为当前页", () => {
  pathname.value = "/index";
  render(<MobileTabBar />);

  expect(screen.getByRole("link", { name: "首页" })).toHaveAttribute("aria-current", "page");
  expect(screen.getByRole("link", { name: "电影" })).not.toHaveAttribute("aria-current");
  expect(screen.getByRole("link", { name: "搜索" })).not.toHaveAttribute("aria-current");
});

test("预渲染把根路径写成空串时仍标记首页为当前页", () => {
  pathname.value = "";
  render(<MobileTabBar />);

  expect(screen.getByRole("link", { name: "首页" })).toHaveAttribute("aria-current", "page");
  expect(screen.getByRole("link", { name: "电影" })).not.toHaveAttribute("aria-current");
});
