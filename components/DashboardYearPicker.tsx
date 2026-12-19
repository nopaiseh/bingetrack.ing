"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

const formatYearLabel = (year: string) => (year === "All Time" ? "全时段" : year);

/** 渲染可搜索的年份选择框，支持键盘定位、确认、取消及点击外部关闭。 */
export default function DashboardYearPicker({
  years,
  selectedYear,
  onSelect,
}: {
  years: Array<string | number>;
  selectedYear: string;
  onSelect: (year: string) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);
  const [listPosition, setListPosition] = useState<{ top?: number; bottom?: number; right: number } | null>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const options = useMemo(
    /** 把年份转成字符串并按输入文本筛选，复用未变化的筛选结果。 */
    () =>
      years.map(String).filter(
        /* 忽略大小写判断年份文本或展示文案是否包含输入词。 */ (year) => {
          const q = query.toLowerCase();
          return year.toLowerCase().includes(q) || formatYearLabel(year).toLowerCase().includes(q);
        },
      ),
    [query, years],
  );

  const activeOption = isOpen && listPosition != null && activeIndex >= 0 && activeIndex < options.length;

  function closeList() {
    setIsOpen(false);
    setQuery("");
    setActiveIndex(-1);
  }

  useEffect(
    /* 注册点击外部关闭的监听，并在卸载时清理。 */ () => {
      /** 点击选择框外部时关闭列表，清空查询和键盘定位状态。 */
      function handleClickOutside(event: MouseEvent) {
        const target = event.target as Node;
        if (pickerRef.current && !pickerRef.current.contains(target) && !listRef.current?.contains(target)) {
          setIsOpen(false);
          setQuery("");
          setActiveIndex(-1);
        }
      }
      document.addEventListener("mousedown", handleClickOutside);
      return /* 移除年份选择框的外部点击监听。 */ () => document.removeEventListener("mousedown", handleClickOutside);
    },
    [],
  );

  useLayoutEffect(
    /* 展开时把列表定位到触发器下方，并随滚动与缩放同步。 */ () => {
      if (!isOpen) return;
      /** 读取触发器位置，换算为视口右对齐的固定定位坐标；下方空间不足时向上翻转。 */
      function updatePosition() {
        const rect = pickerRef.current?.getBoundingClientRect();
        if (!rect) return;
        const right = window.innerWidth - rect.right;
        const spaceBelow = window.innerHeight - rect.bottom;
        const estimatedHeight = 272;
        if (spaceBelow < estimatedHeight && rect.top > spaceBelow) {
          setListPosition({ bottom: window.innerHeight - rect.top + 8, right });
        } else {
          setListPosition({ top: rect.bottom + 8, right });
        }
      }
      updatePosition();
      window.addEventListener("resize", updatePosition);
      window.addEventListener("scroll", updatePosition, true);
      return /* 收起列表时移除定位监听。 */ () => {
        window.removeEventListener("resize", updatePosition);
        window.removeEventListener("scroll", updatePosition, true);
      };
    },
    [isOpen],
  );

  /** 通知父组件选择年份，并关闭列表、清空输入和定位状态。 */
  function selectYear(year: string) {
    onSelect(year);
    setQuery("");
    setIsOpen(false);
    setActiveIndex(-1);
  }

  return (
    <div un-relative="~" ref={pickerRef}>
      <label
        className="surface-control group dashboard-year-control"
        un-flex="~"
        un-items="center"
        un-gap="2"
        un-w="35"
        un-p="y-2.75 l-4 r-3.5"
        un-rounded="full"
        un-cursor="pointer"
        onClick={/* 点击年份选择区域时展开候选列表。 */ () => setIsOpen(true)}
      >
        <span
          className="i-material-symbols-calendar-today-rounded"
          un-inline-block="~"
          un-size="4"
          un-text="[var(--accent)]"
          un-transition="colors"
          un-group-hover="text-[var(--accent-hover)]"
          aria-hidden="true"
        />
        <input
          type="text"
          value={isOpen ? query : formatYearLabel(selectedYear)}
          onChange={
            /* 更新年份查询，展开列表并将键盘定位重置到首项。 */ (event) => {
              setQuery(event.target.value);
              setIsOpen(true);
              setActiveIndex(0);
            }
          }
          onFocus={/* 输入框获得焦点时展开年份列表。 */ () => setIsOpen(true)}
          onBlur={closeList}
          onKeyDown={
            /* 用上下键定位年份、回车确认；Escape 关闭列表、清空查询并保留焦点。 */ (event) => {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                setIsOpen(true);
                setActiveIndex(
                  /* 向下移动一项，最多停在最后一个候选年份。 */ (index) => Math.min(index + 1, options.length - 1),
                );
              } else if (event.key === "ArrowUp") {
                event.preventDefault();
                setIsOpen(true);
                setActiveIndex((index) => (options.length ? Math.max(index - 1, 0) : -1));
              } else if (event.key === "Enter" && activeIndex >= 0 && options[activeIndex]) {
                event.preventDefault();
                selectYear(options[activeIndex]);
              } else if (event.key === "Escape") {
                event.preventDefault();
                closeList();
              }
            }
          }
          placeholder={formatYearLabel(selectedYear)}
          role="combobox"
          aria-label="筛选年份"
          aria-expanded={isOpen}
          aria-controls={isOpen ? "dashboard-year-options" : undefined}
          aria-autocomplete="list"
          aria-activedescendant={activeOption ? `dashboard-year-option-${activeIndex}` : undefined}
          className="bg-transparent dashboard-year-input"
          un-w="full"
          un-text="sm white"
          un-outline="hidden"
          un-cursor="pointer"
        />
        <span
          className={`i-material-symbols-expand-more-rounded inline-block size-3 text-fg-subtle transition-transform duration-300 ${isOpen ? "rotate-180 text-white" : "group-hover:text-white"}`}
          aria-hidden="true"
        />
      </label>

      {/* 列表挂到 body：嵌套在带 backdrop-filter 的面板内时，毛玻璃只能模糊面板自身而透出下方海报。 */}
      {isOpen &&
        listPosition &&
        createPortal(
          <div
            ref={listRef}
            className="surface-overlay"
            un-fixed="~"
            un-z="[var(--z-popover,60)]"
            un-overflow="hidden"
            un-w="36"
            un-rounded="2xl"
            style={{ top: listPosition.top, bottom: listPosition.bottom, right: listPosition.right }}
          >
            <div
              id="dashboard-year-options"
              role="listbox"
              aria-label="年份"
              className="custom-scrollbar"
              un-flex="~ col"
              un-overflow="y-auto"
              un-max="h-64"
              un-p="1"
            >
              {options.length > 0 ? (
                options.map(
                  /* 将候选年份渲染为支持选中态和键盘定位的选项按钮。 */ (year, index) => (
                    <button
                      id={`dashboard-year-option-${index}`}
                      key={year}
                      type="button"
                      role="option"
                      tabIndex={-1}
                      onMouseDown={(event) => event.preventDefault()}
                      aria-selected={selectedYear === year}
                      onMouseEnter={/* 将鼠标指向的年份设为当前活动选项。 */ () => setActiveIndex(index)}
                      onClick={/* 确认点击的年份并关闭选择列表。 */ () => selectYear(year)}
                      data-active={activeIndex === index}
                      data-current={selectedYear === year}
                      className="dropdown-option"
                    >
                      {formatYearLabel(year)}
                    </button>
                  ),
                )
              ) : (
                <div
                  role="option"
                  aria-disabled="true"
                  aria-selected="false"
                  un-p="x-5 y-4"
                  un-text="center sm fg-subtle"
                >
                  无结果
                </div>
              )}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
