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
    <nav
      aria-label="主要导航"
      un-fixed="~"
      un-inset="x-0"
      un-top="0"
      un-z="50"
      un-transition="all"
      un-duration="300"
      un-pointer-events="none"
    >
      <div aria-hidden="true" className="navbar-scroll-blur-mask" />
      <div un-container="~" un-max="w-7xl" un-p="x-4 t-2.5" un-m="x-auto" un-sm="px-6 pt-4" un-lg="px-8">
        <div
          className="surface-panel"
          un-flex="~"
          un-items="center"
          un-justify="between"
          un-w="full"
          un-h="14"
          un-p="x-4"
          un-rounded="2xl"
          un-pointer-events="auto"
          un-sm="px-6"
        >
          <div un-flex="~" un-items="center" un-gap="6">
            <Link
              href="/"
              className="focus-ring group"
              un-flex="~"
              un-items="center"
              un-gap="2.5"
              un-rounded="lg"
              un-cursor="pointer"
            >
              <BrandMark className="size-6 text-white/90 group-hover:rotate-12 transition-transform duration-300" />
              <span un-text="xl fg" un-font="mono light" un-tracking="tight">
                bingetrack
                <span un-m="x--0.5" un-text="[var(--accent)]" un-font="black">
                  .
                </span>
                ing
              </span>
            </Link>

            <div un-hidden="~" un-items="center" un-gap="1.5" un-text="sm" un-font="medium" un-md="flex">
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

          <div un-flex="~" un-items="center" un-gap="3">
            {!onSearchPage && (
              <form onSubmit={handleSearch} className="group" un-hidden="~" un-relative="~" un-md="block">
                <button
                  type="submit"
                  aria-label="搜索"
                  className="focus-ring"
                  un-flex="~"
                  un-absolute="~"
                  un-inset="y-0"
                  un-left="0"
                  un-z="10"
                  un-items="center"
                  un-p="l-3.5"
                  un-rounded="full"
                  un-cursor="pointer"
                >
                  <span
                    className="i-material-symbols-search-rounded"
                    un-inline-block="~"
                    un-size="4"
                    un-text="fg-subtle"
                    un-transition="colors"
                    un-duration="300"
                    un-group-focus-within="text-white"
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
                  className="surface-control"
                  un-block="~"
                  un-w="44"
                  un-p="l-10 r-9 y-1.5"
                  un-text="white sm"
                  un-rounded="full"
                  un-outline="hidden"
                  un-transition="all"
                  un-duration="500"
                  un-ease="out"
                  un-lg="focus:w-56"
                  un-placeholder="white/50"
                />
                <kbd
                  className="text-[10px]"
                  un-inline-flex="~"
                  un-absolute="~"
                  un-top="1/2"
                  un-right="2.5"
                  un-items="center"
                  un-p="x-1.5 y-0.5"
                  un-text="fg-subtle"
                  un-font="mono"
                  un-bg="white/5"
                  un-border="~ white/15"
                  un-rounded="~"
                  un-transition="opacity"
                  un-pointer-events="none"
                  un-translate-y="-1/2"
                  un-group-focus-within="opacity-0"
                >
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
                className="surface-control focus-ring tap-target-expand"
                un-flex="~"
                un-items="center"
                un-justify="center"
                un-shrink="0"
                un-size="9"
                un-text="fg-secondary"
                un-rounded="full"
                un-outline="hidden"
                un-transition="all"
                un-duration="200"
                un-cursor="pointer"
                un-md="hidden"
                un-hover="text-white"
                un-active="scale-95"
              >
                <span
                  className="i-material-symbols-settings-rounded"
                  un-inline-block="~"
                  un-size="4.5"
                  aria-hidden="true"
                />
              </Link>
            )}

            {auth.signedIn ? (
              <form action="/auth/logout" method="POST">
                <button
                  type="submit"
                  className="surface-control focus-ring tap-target-expand"
                  un-inline-flex="~"
                  un-items="center"
                  un-justify="center"
                  un-shrink="0"
                  un-p="x-3.5 y-1.5"
                  un-text="sm fg"
                  un-font="medium"
                  un-rounded="full"
                  un-transition="all"
                  un-duration="200"
                  un-cursor="pointer"
                  un-hover="text-white"
                  un-active="scale-95"
                >
                  退出
                </button>
              </form>
            ) : (
              <button
                type="button"
                disabled={auth.busy}
                onClick={() => void auth.signIn()}
                className="surface-control focus-ring tap-target-expand disabled:active:scale-100"
                un-inline-flex="~"
                un-items="center"
                un-justify="center"
                un-shrink="0"
                un-p="x-3.5 y-1.5"
                un-text="sm fg"
                un-font="medium"
                un-rounded="full"
                un-transition="all"
                un-duration="200"
                un-cursor="pointer"
                un-hover="text-white"
                un-active="scale-95"
                un-disabled="cursor-not-allowed opacity-60"
              >
                {auth.busy ? "验证中…" : "登录"}
              </button>
            )}
          </div>
        </div>

        {auth.error && (
          <p
            role="alert"
            un-w="full"
            un-p="x-4 y-3"
            un-m="t-2"
            un-text="sm red-300"
            un-bg="red-500/10"
            un-border="~ red-500/30"
            un-rounded="xl"
            un-pointer-events="auto"
          >
            {auth.error}
          </p>
        )}
      </div>
    </nav>
  );
}
