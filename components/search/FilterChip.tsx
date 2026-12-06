"use client";

/** 渲染一个已选条件标签及其移除按钮；分类与状态使用强调色，其余属性使用中性色。 */
export default function FilterChip({
  category,
  label,
  accent = false,
  onRemove,
}: {
  category: string;
  label: string;
  accent?: boolean;
  onRemove: () => void;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium text-white shadow-xs ${
        accent ? "border-[var(--accent-border)] bg-[var(--accent-soft)]" : "border-white/15 bg-white/10"
      }`}
    >
      <span un-text="fg-muted">{category}:</span>
      <span>{label}</span>
      <button
        type="button"
        aria-label={`移除${category}筛选：${label}`}
        onClick={onRemove}
        un-p="0.5"
        un-m="l-0.5"
        un-text="fg-secondary"
        un-rounded="~"
        un-transition="colors"
        un-hover="bg-white/15 text-white"
      >
        <span className="i-material-symbols-close-rounded" un-inline-block="~" un-size="3" aria-hidden="true" />
      </button>
    </span>
  );
}
