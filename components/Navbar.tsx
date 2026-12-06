"use client";

import { MAX_SEARCH_QUERY_LENGTH } from "@/lib/api/search-limits";

import { useNavbarAuth } from "@/lib/auth/use-navbar-auth";
import { useEffect, useRef } from "react";
import Link from "next/link";
import BrandMark from "@/components/BrandMark";
import { usePathname, useRouter } from "next/navigation";

/** 渲染当前栏目导航与搜索表单，并处理搜索跳转；768px 以下栏目与搜索由底部标签栏承担。 */
export default function Navbar() {
  const auth = useNavbarAuth();
  const pathname = usePathname();
  const router = useRouter();
  const searchInputRef = useRef<HTMLInputElement>(null);

  /** 监听全局键盘快捷键（'/' 与 '⌘K / Ctrl+K'），快捷聚焦搜索框或跳转搜索页。 */
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isCmdK = (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k";
      const isSlash = e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey;

      if (!isCmdK && !isSlash) return;

      const target = e.target as HTMLElement | null;
      const isEditable =
        target?.isContentEditable ||
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT";

      if (isSlash && isEditable) return;

      e.preventDefault();

      // 搜索页已经有页内输入框，快捷键把焦点交给它，不再显示导航栏里的第二个搜索框。
      if (pathname === "/search") {
        window.dispatchEvent(new CustomEvent("bingetrack:focus-search"));
        return;
      }

      if (window.innerWidth < 768 || !searchInputRef.current) {
        router.push("/search");
        return;
      }

      searchInputRef.current.focus();
      searchInputRef.current.select();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [pathname, router]);

  const navItems: Array<{ name: string; href: string; prefetch?: false }> = [
    { name: "首页", href: "/" },
    { name: "电影", href: "/movies" },
    { name: "电视节目", href: "/shows" },
    { name: "音乐", href: "/albums" },
    { name: "图书", href: "/books" },
    // proxy 会给活动 Cookie 失效的预取返回空 204；关闭 /manage 预取作为纵深防御，也避免管理路由的无谓中间件开销。
    ...(auth.owner ? [{ name: "管理", href: "/manage", prefetch: false as const }] : []),
  ];

  const onSearchPage = pathname === "/search";

  /** 首页要求路径完全匹配，其他栏目按路径前缀判断。预渲染有时把根路径写成内部名 "/index" 或空串，先归一成 "/"。 */
  const path = pathname === "/index" || pathname === "" ? "/" : pathname;
  const isActive = (href: string) => (href === "/" ? path === href : path.startsWith(href));

  /** 阻止表单默认提交，修剪搜索词，再导航到带编码关键词的搜索页。 */
  const handleSearch = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();

    const formData = new FormData(e.currentTarget);
    const query = formData.get("q")?.toString().trim() || "";

    if (query) {
      router.push(`/search?q=${encodeURIComponent(query)}`);
    } else {
      router.push("/search");
    }
  };

  return (
    <nav aria-label="主要导航" className="fixed top-0 inset-x-0 z-50 pointer-events-none transition-all duration-300">
      <div aria-hidden="true" className="navbar-scroll-blur-mask" />
      <div className="container mx-auto max-w-7xl px-4 pt-2.5 sm:px-6 sm:pt-4 lg:px-8">
        <div className="surface-panel pointer-events-auto flex h-14 w-full items-center justify-between px-4 sm:px-6 rounded-2xl">
          <div className="flex items-center gap-6">
            <Link href="/" className="focus-ring flex items-center gap-2.5 group cursor-pointer rounded-lg">
              <BrandMark className="size-6 text-white/90 group-hover:rotate-12 transition-transform duration-300" />
              <span className="font-mono text-xl font-light tracking-tight text-fg">
                bingetrack
                <span className="text-[var(--accent)] font-black -mx-0.5">.</span>
                ing
              </span>
            </Link>

            <div className="hidden md:flex items-center gap-1.5 text-sm font-medium">
              {navItems.map(
                /* 为桌面导航生成栏目链接并标记当前栏目。 */ (item) => (
                  <Link
                    key={item.name}
                    href={item.href}
                    prefetch={item.prefetch}
                    aria-current={isActive(item.href) ? "page" : undefined}
                    className={`focus-ring rounded-lg px-3 py-1.5 transition-all duration-200 ${
                      isActive(item.href)
                        ? "surface-active text-[var(--accent)] font-semibold"
                        : "text-fg-muted hover:text-white hover:bg-white/5"
                    }`}
                  >
                    {item.name}
                  </Link>
                ),
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            {!onSearchPage && (
              <form onSubmit={handleSearch} className="relative group hidden md:block">
                <button
                  type="submit"
                  aria-label="搜索"
                  className="focus-ring absolute inset-y-0 left-0 z-10 flex cursor-pointer items-center rounded-full pl-3.5"
                >
                  <span
                    className="i-material-symbols-search-rounded inline-block size-4 text-fg-subtle group-focus-within:text-white transition-colors duration-300"
                    aria-hidden="true"
                  />
                </button>
                <input
                  ref={searchInputRef}
                  name="q"
                  type="text"
                  placeholder="搜索"
                  maxLength={MAX_SEARCH_QUERY_LENGTH}
                  title={`搜索词最多 ${MAX_SEARCH_QUERY_LENGTH} 个字符`}
                  className="surface-control text-white text-sm rounded-full
              block w-44 lg:focus:w-56 pl-10 pr-9 py-1.5 transition-all duration-500 ease-out
              placeholder-white/50 outline-hidden"
                />
                <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex items-center rounded border border-white/15 bg-white/5 px-1.5 py-0.5 text-[10px] font-mono text-fg-subtle group-focus-within:opacity-0 transition-opacity">
                  ⌘K
                </kbd>
              </form>
            )}

            {/* 768px 以下由底部标签栏承担栏目与搜索入口；站长的管理入口不在标签栏中，单独保留在顶部。同样不能预取 /manage。 */}
            {auth.owner && (
              <Link
                href="/manage"
                prefetch={false}
                aria-label="管理"
                aria-current={isActive("/manage") ? "page" : undefined}
                className="surface-control focus-ring tap-target-expand flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-fg-secondary outline-hidden transition-all duration-200 hover:text-white active:scale-95 md:hidden"
              >
                <span className="i-material-symbols-settings-rounded inline-block size-4.5" aria-hidden="true" />
              </Link>
            )}

            {auth.signedIn ? (
              <form action="/auth/logout" method="POST">
                <button
                  type="submit"
                  className="surface-control focus-ring tap-target-expand inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full px-3.5 py-1.5 text-sm font-medium text-fg transition-all duration-200 hover:text-white active:scale-95"
                >
                  退出
                </button>
              </form>
            ) : (
              <button
                type="button"
                disabled={auth.busy}
                onClick={() => void auth.signIn()}
                className="surface-control focus-ring tap-target-expand inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full px-3.5 py-1.5 text-sm font-medium text-fg transition-all duration-200 hover:text-white active:scale-95 disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100"
              >
                {auth.busy ? "验证中…" : "登录"}
              </button>
            )}
          </div>
        </div>

        {auth.error && (
          <p
            role="alert"
            className="pointer-events-auto mt-2 w-full rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300"
          >
            {auth.error}
          </p>
        )}
      </div>
    </nav>
  );
}
