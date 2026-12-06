import type { ReactNode } from "react";

type SectionHeaderProps = {
  /** 标题元素 id；供外层 section 的 aria-labelledby 使用。 */
  id?: string;
  title: string;
  /** 紧跟标题的小字，比如数量。 */
  meta?: ReactNode;
  /** 右侧操作区，例如「查看全部」；点击区需至少 24px 高。 */
  action?: ReactNode;
  /** 收紧标题到内容的间距（mb-3）；默认 mb-4。横滑列表自行传 className="mb-1"。 */
  tight?: boolean;
  className?: string;
};

/**
 * 全站区块标题：统一字号、底部分隔线与到内容的间距。
 * tight 用于横向滑动列表等需要更紧凑的场景；className 若已带 mb-* 则不再套默认下边距。
 */
export default function SectionHeader({ id, title, meta, action, tight = false, className = "" }: SectionHeaderProps) {
  const marginClass = /\bmb-\S+/.test(className) ? "" : tight ? "mb-3" : "mb-4";
  return (
    <div
      className={`flex min-h-6 items-baseline justify-between gap-3 border-b border-white/10 pb-3${marginClass ? ` ${marginClass}` : ""}${className ? ` ${className}` : ""}`}
    >
      <div un-flex="~" un-items="baseline" un-gap="2" un-min="w-0">
        <h2 id={id} un-text="lg fg" un-font="semibold" un-leading="snug">
          {title}
        </h2>
        {meta != null ? (
          <span un-text="sm fg-muted" un-font="mono">
            {meta}
          </span>
        ) : null}
      </div>
      {action ? (
        <div un-flex="~" un-items="center" un-self="center" un-shrink="0">
          {action}
        </div>
      ) : null}
    </div>
  );
}
