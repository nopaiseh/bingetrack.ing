"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";

/**
 * 解析截断行数：仅接受有限正整数（截断小数）；非法值回落到默认。
 * 默认：persistClamp 为 4，否则为 3。
 */
export function resolveClampLines(lines: number | undefined, persistClamp: boolean): number {
  const fallback = persistClamp ? 4 : 3;
  if (lines == null || !Number.isFinite(lines)) return fallback;
  const normalized = Math.trunc(lines);
  return normalized >= 1 ? normalized : fallback;
}

/**
 * 解析桌面（≥1024px）截断行数：仅接受有限正整数；未传或非法返回 undefined（不启用桌面覆盖）。
 */
export function resolveDesktopClampLines(desktopLines: number | undefined): number | undefined {
  if (desktopLines == null || !Number.isFinite(desktopLines)) return undefined;
  const normalized = Math.trunc(desktopLines);
  return normalized >= 1 ? normalized : undefined;
}

/**
 * 长简介默认按行截断，超出时用粉色展开／收起按钮（aria-expanded，命中区 ≥44px）。
 * persistClamp：各断点都保持截断；否则 ≥1024px 取消截断。
 * desktopLines：仅在 persistClamp 时生效；≥1024px 改用该行数（如详情页桌面 10 行）。
 * fullWidth：不限制 70ch，占满容器宽度（详情页左栏／季详情用）。
 *
 * 行数 3／4 继续用 Uno 静态类（`line-clamp-3`／`line-clamp-4`），保证现有页面像素一致；
 * 其他正整数用 `--clamp-lines` + `.clamped-copy-n`，避开工具类静态提取限制。
 * 桌面覆盖用 `--clamp-lines-lg` + `.clamped-copy-n--lg`。
 */
export default function ClampedCopy({
  text,
  className = "",
  persistClamp = false,
  lines,
  desktopLines,
  expandLabel = "展开简介 ▾",
  collapseLabel = "收起简介 ▴",
  fullWidth = false,
}: {
  text: string;
  className?: string;
  persistClamp?: boolean;
  /** 截断行数（正整数）；默认 persistClamp 为 4，否则为 3。非法值回落默认。 */
  lines?: number;
  /**
   * 桌面（≥1024px／lg）截断行数；仅 persistClamp 时生效。
   * 未传或非法则桌面与移动端同为 lines 默认行为。
   */
  desktopLines?: number;
  expandLabel?: string;
  collapseLabel?: string;
  fullWidth?: boolean;
}) {
  const clampLines = resolveClampLines(lines, persistClamp);
  const desktopClampLines = persistClamp ? resolveDesktopClampLines(desktopLines) : undefined;
  const textRef = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [needsClamp, setNeedsClamp] = useState(false);

  useLayoutEffect(() => {
    const el = textRef.current;
    if (!el) return;

    const measure = () => {
      if (expanded) return;
      setNeedsClamp(el.scrollHeight > el.clientHeight + 1);
    };

    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [text, expanded, clampLines, desktopClampLines, persistClamp]);

  const useStaticClamp = clampLines === 3 || clampLines === 4;
  const useDesktopOverride = desktopClampLines != null;

  const clampClass = expanded
    ? ""
    : useStaticClamp
      ? clampLines === 4
        ? persistClamp
          ? useDesktopOverride
            ? "line-clamp-4 clamped-copy-n--lg"
            : "line-clamp-4"
          : "line-clamp-4 lg:line-clamp-none"
        : persistClamp
          ? useDesktopOverride
            ? "line-clamp-3 clamped-copy-n--lg"
            : "line-clamp-3"
          : "line-clamp-3 lg:line-clamp-none"
      : persistClamp
        ? useDesktopOverride
          ? "clamped-copy-n clamped-copy-n--lg"
          : "clamped-copy-n"
        : "clamped-copy-n clamped-copy-n--lg-free";

  const clampStyle: CSSProperties | undefined = (() => {
    if (expanded) return undefined;
    const style: Record<string, string> = {};
    if (!useStaticClamp) {
      style["--clamp-lines"] = String(clampLines);
    }
    if (useDesktopOverride) {
      style["--clamp-lines-lg"] = String(desktopClampLines);
    }
    return Object.keys(style).length > 0 ? (style as CSSProperties) : undefined;
  })();

  // Wind4 下 leading-* 经 --un-leading 始终压过 text-* 行高；md+ 钉 leading-6(=1.5rem) 以对齐 Wind3 时 text-base 行高胜出的观感。
  const body = `${fullWidth ? "min-w-0" : "max-w-[70ch]"} whitespace-pre-line text-left text-sm leading-7 tracking-wide text-fg-secondary wrap-break-word md:text-base md:leading-6 ${clampClass} ${className}`;

  return (
    <div un-min="w-0">
      <p ref={textRef} className={body} style={clampStyle}>
        {text}
      </p>
      {needsClamp ? (
        <button
          type="button"
          aria-expanded={expanded}
          un-inline-flex="~"
          un-items="center"
          un-min="h-11"
          un-m="t-1"
          un-text="sm [var(--accent-hover)]"
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? collapseLabel : expandLabel}
        </button>
      ) : null}
    </div>
  );
}
