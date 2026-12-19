"use client";

/** 展示路由加载失败提示，通过 reset 回调让用户重试当前页面。 */
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div
      un-flex="~"
      un-container="~"
      un-items="center"
      un-justify="center"
      un-min="h-[70vh]"
      un-max="w-3xl"
      un-p="x-6 y-24"
      un-m="x-auto"
    >
      <section
        className="surface-panel"
        un-w="full"
        un-p="8"
        un-text="center"
        un-border="~ red-400/20"
        un-rounded="2xl"
        un-sm="p-12"
      >
        <p un-text="sm red-400" un-font="mono bold" un-tracking="widest">
          暂时无法加载
        </p>
        <h1 un-m="t-3" un-text="2xl white" un-font="bold" un-sm="text-3xl">
          媒体数据出了点问题
        </h1>
        <p un-max="w-lg" un-m="x-auto t-3" un-text="sm fg-muted" un-leading="6">
          数据服务可能暂时不可用。你可以稍后再试，或立即重新加载当前页面。
        </p>
        <button
          type="button"
          onClick={reset}
          className="focus-ring"
          un-inline-flex="~"
          un-items="center"
          un-gap="2"
          un-p="x-5 y-3"
          un-m="t-7"
          un-text="sm [var(--danger)]"
          un-font="bold"
          un-bg="[var(--danger-soft)]"
          un-border="~ red-400/40"
          un-rounded="xl"
          un-transition="colors"
          un-cursor="pointer"
          un-hover="bg-red-500/25 text-red-300"
        >
          <span className="i-material-symbols-refresh-rounded" un-inline-block="~" un-size="4" aria-hidden="true" />
          重新加载
        </button>
      </section>
    </div>
  );
}
