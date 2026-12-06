import Link from "next/link";
import ThemeToggle from "./ThemeToggle";
import BrandMark from "@/components/BrandMark";

/** 渲染站点页脚、品牌链接及所用平台标识。 */
export default function Footer() {
  return (
    <footer className="content-visibility-auto" un-relative="~" un-z="1" un-p="b-28" un-m="t-auto" un-md="pb-6">
      {/* 与导航栏同宽同圆角的悬浮玻璃面板，首尾呼应；手机端底部留白让出标签栏。 */}
      <div un-container="~" un-max="w-7xl" un-p="x-4" un-m="x-auto" un-sm="px-6" un-lg="px-8">
        <div className="surface-panel" un-p="x-5 y-5" un-rounded="2xl" un-sm="px-6">
          <div un-flex="~ col" un-items="center" un-justify="between" un-gap="6" un-lg="flex-row">
            <div un-flex="~ col" un-items="center" un-gap="3" un-shrink="0" un-sm="flex-row" un-md="gap-4">
              <Link
                href="/"
                className="group"
                un-flex="~"
                un-items="center"
                un-gap="2.5"
                un-opacity="90"
                un-transition="opacity"
                un-duration="300"
                un-cursor="pointer"
                un-hover="opacity-100"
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
              <span un-hidden="~" un-text="white/20" un-sm="block">
                |
              </span>
              <span un-text="fg-secondary xs" un-font="mono">
                &copy; 1990 – {new Date().getFullYear()} 个人媒体记录平台
              </span>
            </div>

            <div
              un-flex="~ col"
              un-items="center"
              un-justify="center"
              un-gap="4"
              un-text="fg-subtle"
              un-sm="flex-row"
              un-lg="justify-end"
            >
              <div un-flex="~" un-items="center" un-gap="3.5" un-sm="gap-4">
                <a
                  href="https://nextjs.org/"
                  target="_blank"
                  rel="noreferrer"
                  title="Next.js - 现代化全栈框架"
                  aria-label="Next.js 官网"
                  un-transition="colors"
                  un-duration="300"
                  un-hover="text-white"
                >
                  <svg un-size="4.5" un-fill="current" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M18.665 21.162V7.124h2.15v14.038h-2.15zM12 0C5.373 0 0 5.373 0 12s5.373 12 12 12c3.059 0 5.868-1.15 8.007-3.045L8.528 7.124H6.299v9.714h1.996V9.658l10.89 13.064A11.94 11.94 0 0 0 12 24C5.373 24 0 18.627 0 12S5.373 0 12 0z" />
                  </svg>
                </a>

                <a
                  href="https://unocss.dev/"
                  target="_blank"
                  rel="noreferrer"
                  title="UnoCSS - 即时原子化 CSS 引擎"
                  aria-label="UnoCSS 官网"
                  un-transition="colors"
                  un-duration="300"
                  un-hover="text-[#FAD000]"
                >
                  <svg un-size="4.5" un-fill="current" viewBox="0 0 220 220" aria-hidden="true">
                    <path
                      d="M117.444 167.888C117.444 140.273 139.83 117.888 167.444 117.888V117.888C195.058 117.888 217.444 140.273 217.444 167.888V167.888C217.444 195.502 195.058 217.888 167.444 217.888V217.888C139.83 217.888 117.444 195.502 117.444 167.888V167.888Z"
                      opacity="0.8"
                    />
                    <path d="M117.444 53C117.444 25.3858 139.83 3 167.444 3V3C195.058 3 217.444 25.3858 217.444 53V98C217.444 100.761 215.205 103 212.444 103H122.444C119.683 103 117.444 100.761 117.444 98V53Z" />
                    <path
                      d="M102 167.888C102 195.502 79.6142 217.888 52 217.888V217.888C24.3858 217.888 2 195.502 2 167.888L2 122.888C2 120.126 4.23859 117.888 7 117.888L97 117.888C99.7614 117.888 102 120.126 102 122.888L102 167.888Z"
                      opacity="0.6"
                    />
                  </svg>
                </a>

                <a
                  href="https://supabase.com/"
                  target="_blank"
                  rel="noreferrer"
                  title="Supabase - 开源数据库平台"
                  aria-label="Supabase 官网"
                  un-transition="colors"
                  un-duration="300"
                  un-hover="text-[#3ECF8E]"
                >
                  <svg un-size="4.5" un-fill="current" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M21.362 9.354H12V.312a.312.312 0 0 0-.533-.22L.15 11.373a.625.625 0 0 0 .442 1.069H12v9.042a.312.312 0 0 0 .533.22l11.317-11.28a.625.625 0 0 0-.488-1.07Z" />
                  </svg>
                </a>

                <a
                  href="https://vercel.com/"
                  target="_blank"
                  rel="noreferrer"
                  title="Vercel - 前端云与部署平台"
                  aria-label="Vercel 官网"
                  un-transition="colors"
                  un-duration="300"
                  un-hover="text-white"
                >
                  <svg un-size="4" un-fill="current" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M24 22.525H0l12-21.05 12 21.05z" />
                  </svg>
                </a>

                <a
                  href="https://sentry.io/"
                  target="_blank"
                  rel="noreferrer"
                  title="Sentry - 异常监控与性能追踪"
                  aria-label="Sentry 官网"
                  un-transition="colors"
                  un-duration="300"
                  un-hover="text-[#C9C1F0]"
                >
                  <svg un-size="4.5" un-fill="current" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M13.036 0c.937 0 1.764.57 2.1 1.442l8.72 20.316a2.29 2.29 0 0 1-2.11 3.197c-.8 0-1.53-.417-1.928-1.096l-2.072-3.535a9.353 9.353 0 0 0-4.148.974l1.246 2.126a.573.573 0 0 1-.497.864c-.2 0-.383-.104-.482-.274l-1.396-2.383a9.42 9.42 0 0 0-1.89.043l.896 1.53c.123.21.123.47 0 .68a.784.784 0 0 1-.68.397c-.25 0-.482-.132-.605-.345L8.74 21.22a9.37 9.37 0 0 0-1.396.657l.55 1.055a.573.573 0 0 1-.508.84c-.214 0-.412-.116-.513-.306l-.768-1.472A9.395 9.395 0 0 0 2.29 19.49a2.29 2.29 0 0 1-.365-4.55 9.4 9.4 0 0 0 5.485-2.834L11.028 1.48A2.29 2.29 0 0 1 13.036 0Z" />
                  </svg>
                </a>

                <span un-text="white/20">|</span>

                <a
                  href="https://github.com/nopaiseh/bingetrack.ing"
                  target="_blank"
                  rel="noreferrer"
                  un-transition="colors"
                  un-duration="300"
                  un-hover="text-white"
                  title="GitHub - 站长源码仓库"
                  aria-label="在 GitHub 上查看源码"
                >
                  <svg un-size="5" un-fill="current" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 .7a11.5 11.5 0 0 0-3.64 22.4c.58.1.79-.25.79-.56v-2.23c-3.22.7-3.9-1.37-3.9-1.37-.53-1.34-1.29-1.7-1.29-1.7-1.05-.72.08-.71.08-.71 1.17.08 1.78 1.2 1.78 1.2 1.04 1.78 2.72 1.26 3.38.97.1-.75.4-1.26.74-1.55-2.57-.3-5.27-1.29-5.27-5.69 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.16 1.18a10.9 10.9 0 0 1 5.76 0c2.2-1.49 3.16-1.18 3.16-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.41-2.71 5.39-5.29 5.68.42.36.79 1.06.79 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .7Z" />
                  </svg>
                </a>
              </div>

              <span un-hidden="~" un-text="white/20" un-sm="block">
                |
              </span>

              <div un-flex="~" un-items="center" un-justify="center">
                <ThemeToggle />
              </div>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
