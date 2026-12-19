"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/** 监听站内链接点击与路由变化，在视口顶端提供即时的微光进度反馈。 */
export default function NavigationProgressBar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);
  const visibleRef = useRef(false);
  const lastPathRef = useRef(`${pathname}?${searchParams.toString()}`);

  // 路由发生实际变化时推进到 100% 并淡出（未启动进度条时忽略，避免 /search 筛选 replaceState 误挂载）
  useEffect(() => {
    const currentPath = `${pathname}?${searchParams.toString()}`;
    if (currentPath === lastPathRef.current) return;
    lastPathRef.current = currentPath;

    if (!visibleRef.current) return;

    const finishTimer = setTimeout(() => {
      setProgress(100);
    }, 0);

    const resetTimer = setTimeout(() => {
      visibleRef.current = false;
      setVisible(false);
      setProgress(0);
    }, 250);

    return () => {
      clearTimeout(finishTimer);
      clearTimeout(resetTimer);
    };
  }, [pathname, searchParams]);

  // 冒泡阶段监听站内 a 标签点击，确保 UnsavedGuard 等捕获阶段拦截取消后不会误启动
  useEffect(() => {
    const handleAnchorClick = (event: MouseEvent) => {
      // 忽略右键、中键、新窗口打开以及已被阻止的点击
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.shiftKey
      ) {
        return;
      }

      const target = (event.target as HTMLElement)?.closest("a");
      if (!target || !target.href) return;

      let targetUrl: URL;
      let currentUrl: URL;
      try {
        targetUrl = new URL(target.href, window.location.href);
        currentUrl = new URL(window.location.href);
      } catch {
        return;
      }

      // 仅处理同源、非纯锚点变化且目标地址不同的点击
      if (targetUrl.origin !== currentUrl.origin) return;
      if (target.hasAttribute("download") || target.target === "_blank") return;
      if (targetUrl.pathname === currentUrl.pathname && targetUrl.search === currentUrl.search) {
        return;
      }

      visibleRef.current = true;
      setVisible(true);
      setProgress(30);
    };

    document.addEventListener("click", handleAnchorClick);
    return () => document.removeEventListener("click", handleAnchorClick);
  }, []);

  // 处于加载中时模拟进度逐渐向前推进（减少动态偏好下跳过定时器）
  useEffect(() => {
    if (!visible) return;
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    const interval = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 85) return prev;
        const increment = Math.max(1, Math.floor((90 - prev) / 6));
        return prev + increment;
      });
    }, 180);

    return () => clearInterval(interval);
  }, [visible]);

  if (!visible && progress === 0) return null;

  return (
    <div
      role="progressbar"
      aria-label="页面流转加载进度"
      aria-valuenow={progress}
      aria-valuemin={0}
      aria-valuemax={100}
      un-fixed="~"
      un-top="0"
      un-left="0"
      un-z="[var(--z-progress,120)]"
      un-w="full"
      un-h="[2.5px]"
      un-transition="opacity"
      un-duration="200"
      un-pointer-events="none"
      style={{ opacity: visible ? 1 : 0 }}
    >
      <div
        un-h="full"
        un-bg="linear-to-r/srgb"
        un-from="[var(--accent-dark)]"
        un-via="[var(--accent)]"
        un-to="[var(--accent-hover)]"
        un-transition="[width]"
        un-duration="200"
        un-ease="out"
        style={{ width: `${progress}%` }}
      />
    </div>
  );
}
