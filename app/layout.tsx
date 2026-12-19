import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { SpeedInsights } from "@vercel/speed-insights/next";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import MobileTabBar from "@/components/MobileTabBar";
import HideOnAdmin from "@/components/HideOnAdmin";
import IdleSession from "@/components/IdleSession";
import NavigationProgressBar from "@/components/NavigationProgressBar";
import DoodleProvider from "@/components/doodles/DoodleProvider";
import NavLayoutSync from "@/components/NavLayoutSync";
import { NAV_LAYOUT_BOOT_SCRIPT } from "@/lib/nav-breakpoint";
import { getDoodleBootData } from "@/lib/doodles/boot-data";
import { DOODLE_BOOT_SCRIPT } from "@/lib/doodles/boot-script";
import { DOODLES } from "@/lib/doodles/registry";
import { SITE_URL } from "@/lib/site";
import { DEFAULT_CANVAS, DEFAULT_FAVICONS, FAVICON_PNG_ID, FAVICON_SVG_ID } from "@/lib/themes";
import "./globals.css";

// 界面与数字都经 next/font 自托管，满足 font-src 'self'。
// Noto Sans SC 的 next/font 子集不含汉字，中文走字体栈里的 Noto Sans SC / 思源黑体。
const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist",
  display: "swap",
  fallback: [
    "Noto Sans SC",
    "Noto Sans CJK SC",
    "Source Han Sans SC",
    "Source Han Sans",
    "PingFang SC",
    "Hiragino Sans GB",
    "Microsoft YaHei",
  ],
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
  display: "swap",
  fallback: ["Noto Sans Mono CJK SC"],
});

export const viewport: Viewport = {
  themeColor: DEFAULT_CANVAS,
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "bingetrack.ing - 个人媒体记录平台",
    template: "%s | bingetrack.ing",
  },
  description: "记录、检索并回顾电影、电视节目、专辑与图书。",
  applicationName: "bingetrack.ing",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "bingetrack.ing",
  },
  openGraph: {
    type: "website",
    locale: "zh_CN",
    siteName: "bingetrack.ing",
    title: "bingetrack.ing - 个人媒体记录平台",
    description: "记录、检索并回顾电影、电视节目、专辑与图书。",
  },
};

/** 设置中文文档、全局导航、页脚和主要内容容器，并挂载性能统计与路由流转组件。 */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" className={`${geist.variable} ${geistMono.variable}`} suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://image.tmdb.org" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://image.tmdb.org" />
        {/* React 水合后由 DoodleProvider 更新品牌图标；提前改 href 会生成重复标签。 */}
        <link
          rel="icon"
          id={FAVICON_SVG_ID}
          type="image/svg+xml"
          href={DEFAULT_FAVICONS.svg}
          suppressHydrationWarning
        />
        <link
          rel="icon"
          id={FAVICON_PNG_ID}
          type="image/png"
          sizes="32x32"
          href={DEFAULT_FAVICONS.png}
          suppressHydrationWarning
        />
        <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
        <script
          data-doodles={JSON.stringify(getDoodleBootData(DOODLES))}
          dangerouslySetInnerHTML={{ __html: DOODLE_BOOT_SCRIPT }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html: NAV_LAYOUT_BOOT_SCRIPT,
          }}
        />
      </head>
      <body
        un-flex="~ col"
        un-relative="~"
        un-min="h-screen"
        un-text="fg"
        un-font="sans"
        un-leading="normal"
        un-tracking="normal"
        un-bg="[var(--canvas)]"
        un-selection="bg-[var(--accent-soft)] text-white"
      >
        <Suspense fallback={null}>
          <NavigationProgressBar />
        </Suspense>

        <a
          href="#main-content"
          className="surface-raised sr-only focus:not-sr-only"
          un-fixed="~"
          un-top="4"
          un-left="4"
          un-z="[var(--z-skip,100)]"
          un-p="x-4 y-2"
          un-text="sm white"
          un-font="semibold"
          un-border="~ [var(--accent-border)]"
          un-rounded="lg"
          un-focus="border-[var(--accent)]"
        >
          跳到主要内容
        </a>

        <DoodleProvider>
          <NavLayoutSync />
          <IdleSession />
          <HideOnAdmin>
            <Navbar />
          </HideOnAdmin>

          <main id="main-content" tabIndex={-1} un-flex="~ 1 col" un-relative="~" un-z="1">
            {children}
          </main>

          <HideOnAdmin>
            <Footer />
          </HideOnAdmin>
          <HideOnAdmin>
            <MobileTabBar />
          </HideOnAdmin>
          <SpeedInsights />
        </DoodleProvider>
      </body>
    </html>
  );
}
