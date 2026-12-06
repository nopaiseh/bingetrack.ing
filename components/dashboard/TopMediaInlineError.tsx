/** 年度精选加载失败时的行内提示，样式与看板既有错误条一致，附带重试。 */
export default function TopMediaInlineError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div
      role="alert"
      un-flex="~ wrap"
      un-items="center"
      un-justify="between"
      un-gap="3"
      un-p="x-4 y-3"
      un-text="sm red-200"
      un-bg="red-500/10"
      un-border="~ red-400/30"
      un-rounded="xl"
    >
      <span>{message}</span>
      <button
        type="button"
        onClick={onRetry}
        un-shrink="0"
        un-p="x-3 y-1"
        un-text="red-100"
        un-border="~ red-400/40"
        un-rounded="lg"
        un-transition="colors"
        un-hover="bg-red-500/20"
      >
        重试
      </button>
    </div>
  );
}
