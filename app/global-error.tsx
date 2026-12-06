"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

/** 上报根级渲染错误，并提供独立的 HTML 错误页面与整页刷新入口。 */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(
    /* 在错误对象变化时将异常发送给 Sentry。 */ () => {
      Sentry.captureException(error);
    },
    [error],
  );

  return (
    <html lang="zh-CN">
      <body un-min="h-screen" un-text="fg" un-bg="[var(--canvas)]">
        <main
          un-flex="~"
          un-items="center"
          un-justify="center"
          un-min="h-screen"
          un-max="w-3xl"
          un-p="x-6 y-24"
          un-m="x-auto"
        >
          <section
            className="surface-muted"
            un-w="full"
            un-p="8"
            un-text="center"
            un-border="~ red-400/20"
            un-rounded="2xl"
          >
            <p un-text="sm red-400" un-font="mono bold" un-tracking="widest">
              暂时无法加载
            </p>
            <h1 un-m="t-3" un-text="2xl white" un-font="bold">
              应用程序遇到问题
            </h1>
            <p un-max="w-lg" un-m="x-auto t-3" un-text="sm fg-muted" un-leading="6">
              请稍后重试，或立即重新加载应用程序。
            </p>
            <button
              type="button"
              onClick={/* 重新加载整个页面以重试根级渲染。 */ () => window.location.reload()}
              className="surface-active"
              un-inline-flex="~"
              un-items="center"
              un-gap="2"
              un-p="x-5 y-3"
              un-m="t-7"
              un-text="sm red-400"
              un-font="bold"
              un-border="~ red-400/40"
              un-rounded="xl"
              un-transition="colors"
              un-hover="bg-red-500/25"
            >
              <span className="i-material-symbols-refresh-rounded" un-inline-block="~" un-size="4" aria-hidden="true" />
              重新加载
            </button>
          </section>
        </main>
      </body>
    </html>
  );
}
