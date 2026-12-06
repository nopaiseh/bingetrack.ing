"use client";

/** 一行筛选：左侧标题，右侧「全部」和可多选的圆角按钮；窄屏换行，避免撑宽页面。 */
export default function FilterOptionRow({
  label,
  options,
  selected,
  onClear,
  onToggle,
}: {
  label: string;
  options: { value: string; label: string }[];
  selected: readonly string[];
  onClear: () => void;
  onToggle: (value: string) => void;
}) {
  const isAllSelected = selected.length === 0;

  return (
    <div
      role="group"
      aria-label={label}
      un-flex="~ col"
      un-items="start"
      un-gap="3"
      un-p="y-3.5"
      un-border="b white/10"
      un-sm="flex-row gap-0"
    >
      <span
        un-shrink="0"
        un-w="16"
        un-m="t-1.5"
        un-text="fg-muted sm"
        un-font="medium"
        un-tracking="wider"
        aria-hidden="true"
      >
        {label}
      </span>
      <div un-flex="~ 1 wrap" un-items="center" un-gap="x-3 y-2" un-max="w-full">
        <button
          type="button"
          aria-pressed={isAllSelected}
          onClick={/* 清除当前分类的限制。 */ onClear}
          className={`min-h-10 shrink-0 rounded-full px-4 py-1.5 text-sm transition-all duration-300 ${
            isAllSelected ? "filter-option-active" : "filter-option"
          }`}
        >
          全部
        </button>

        {options.map(
          /* 渲染分类选项按钮。 */ (option) => {
            const isSelected = selected.includes(option.value);
            return (
              <button
                type="button"
                key={option.value}
                aria-pressed={isSelected}
                onClick={/* 切换分类选项。 */ () => onToggle(option.value)}
                className={`group flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-4 py-1.5 text-sm transition-all duration-300 ${
                  isSelected ? "filter-option-active" : "filter-option"
                }`}
              >
                {option.label}
                {isSelected && (
                  <span
                    className="i-material-symbols-close-rounded"
                    un-inline-block="~"
                    un-size="3"
                    un-m="l-1"
                    un-opacity="60"
                    un-transition="opacity"
                    un-group-hover="opacity-100"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          },
        )}
      </div>
    </div>
  );
}
