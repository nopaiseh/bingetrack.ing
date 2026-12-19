"use client";

import { useSyncExternalStore } from "react";
import { sgtDateKey } from "@/lib/upcoming";

const listeners = new Set<() => void>();
let timerId: number | null = null;

function notify() {
  for (const listener of listeners) listener();
}

function subscribeToSgtToday(onChange: () => void) {
  listeners.add(onChange);
  if (listeners.size === 1) {
    timerId = window.setInterval(notify, 60_000);
    document.addEventListener("visibilitychange", notify);
  }
  return () => {
    listeners.delete(onChange);
    if (listeners.size === 0) {
      if (timerId !== null) {
        window.clearInterval(timerId);
        timerId = null;
      }
      document.removeEventListener("visibilitychange", notify);
    }
  };
}

/** 订阅新加坡日历日（全页共享单一 60s 定时器与 visibilitychange 监听），跨午夜自动刷新倒计时。 */
export function useSgtToday(renderedOn?: string): string {
  return useSyncExternalStore(subscribeToSgtToday, sgtDateKey, () => renderedOn ?? sgtDateKey());
}
