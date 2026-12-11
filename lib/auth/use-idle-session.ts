"use client";

import { useEffect } from "react";
import {
  ACTIVITY_REPORT_INTERVAL,
  IDLE_SESSION_KEY,
  IDLE_TIMEOUT,
  clearIdleSession,
  readIdleActivityAt,
  resetIdleSession,
  signalIdleLogout,
  watchIdleSession,
} from "@/lib/auth/idle";
import { replaceDocument } from "@/lib/auth/location";
import { fetchSessionStatusWithRetry } from "@/lib/auth/session-status";

const REPORT_PREFIX = "bingetrack:activity-report:v1:";

/**
 * 按需加载浏览器认证客户端。
 * 仅在服务端登出请求失败时清本地可读会话；导航与空闲状态不依赖浏览器 supabase 会话。
 */
function loadAuthBrowser() {
  return import("./browser").then((mod) => mod.getAuthBrowser());
}

function rememberReport(userId: string, now: number) {
  try {
    localStorage.setItem(`${REPORT_PREFIX}${userId}`, String(now));
  } catch {
    /* 内存中的上次上报时间仍能限制本页频率。 */
  }
}

function lastReportAt(userId: string, memory: number) {
  try {
    const stored = Number(localStorage.getItem(`${REPORT_PREFIX}${userId}`));
    if (Number.isFinite(stored)) return Math.max(memory, stored);
  } catch {
    /* 只用本页记录。 */
  }
  return memory;
}

export type ActivityReport = "throttled" | "ok" | "unauthorized";

/** Passkey 等软导航登录成功后发出，让已经挂载的 IdleSession 开始订阅。 */
export const SIGNED_IN_EVENT = "bingetrack:signed-in";

const CONTROL_OR_WHITESPACE = /[\u0000-\u001f\u007f\s]/;
const SAME_SITE_ORIGIN = "https://same-site.invalid";

/** 跳转目标只允许站内相对路径：拒绝控制字符/空白、反斜杠或编码后变成 // 的地址，最后用 URL 解析确认没换域名。 */
export function isSameSitePath(target: string): boolean {
  if (CONTROL_OR_WHITESPACE.test(target)) return false;
  if (!target.startsWith("/")) return false;
  if (target.replace(/\\/g, "/").startsWith("//")) return false;
  try {
    const decoded = decodeURIComponent(target);
    if (decoded.replace(/\\/g, "/").startsWith("//")) return false;
    const url = new URL(target, SAME_SITE_ORIGIN);
    return url.origin === SAME_SITE_ORIGIN;
  } catch {
    return false;
  }
}

/** 服务端拒绝活动上报时立刻登出，避免过期会话留在浏览器里。target 只能是站内路径。 */
export function logoutEverywhere(target = "/") {
  const next = isSameSitePath(target) ? target : "/";
  clearIdleSession(IDLE_SESSION_KEY);
  void fetch("/auth/logout", { method: "POST", credentials: "same-origin", cache: "no-store" })
    .catch(() => loadAuthBrowser().then((db) => db.auth.signOut({ scope: "local" })))
    .finally(() => {
      replaceDocument(next);
    });
}

/** 已登录时，真实操作最多每分钟上报一次。401 表示服务端已经不承认这份会话。 */
export async function reportIdleActivity(userId: string, memoryAt: number, now = Date.now()): Promise<ActivityReport> {
  const last = lastReportAt(userId, memoryAt);
  if (last > 0 && now - last < ACTIVITY_REPORT_INTERVAL) return "throttled";
  rememberReport(userId, now);
  try {
    const response = await fetch("/auth/activity", { method: "POST", credentials: "same-origin", cache: "no-store" });
    if (response.status === 401) return "unauthorized";
  } catch {
    /* 网络失败不登出，下一次操作会再试。 */
  }
  return "ok";
}

/** 只有明确的 2xx 才算探测成功；网络错误与 403/503 不能用来重置本地空闲时钟。 */
async function probeActivity(): Promise<"ok" | "unauthorized" | "failed"> {
  try {
    const response = await fetch("/auth/activity", { method: "POST", credentials: "same-origin", cache: "no-store" });
    if (response.status === 401) return "unauthorized";
    if (response.ok) return "ok";
  } catch {
    /* 网络失败。 */
  }
  return "failed";
}

/** 在根布局订阅会话。管理区不挂导航栏，所以空闲计时不能放在 Navbar 里。 */
export function useIdleSession() {
  useEffect(() => {
    let cancelled = false;
    let started = false;
    let armGeneration = 0;
    let stopIdle: (() => void) | undefined;
    const memory = { at: 0 };

    const expire = () => {
      signalIdleLogout(IDLE_SESSION_KEY);
      logoutEverywhere();
    };

    const report = () => {
      const now = Date.now();
      void reportIdleActivity(IDLE_SESSION_KEY, memory.at, now).then((result) => {
        if (result === "throttled") return;
        memory.at = now;
        if (result === "unauthorized") expire();
      });
    };

    const arm = async (fromSignInEvent: boolean) => {
      if (cancelled) return;
      if (started && !fromSignInEvent) return;

      const generation = ++armGeneration;

      if (fromSignInEvent) {
        stopIdle?.();
        stopIdle = undefined;
        started = false;
      } else {
        const status = await fetchSessionStatusWithRetry(() => cancelled || generation !== armGeneration);
        if (cancelled || generation !== armGeneration) return;
        if (!status) return;
        if (!status.signedIn) {
          // 表单 POST 登出不会走 logoutEverywhere；确认未登录后清掉本地截止，避免同标签再登录沿用旧期限。
          clearIdleSession(IDLE_SESSION_KEY);
          return;
        }

        const stored = readIdleActivityAt(IDLE_SESSION_KEY);
        if (stored !== null && Date.now() - stored >= IDLE_TIMEOUT) {
          const probe = await probeActivity();
          if (cancelled || generation !== armGeneration) return;
          if (probe === "unauthorized") {
            expire();
            return;
          }
          if (probe === "ok") {
            // 服务端仍承认会话（例如刚换了魔法链接），才清掉过期的本地截止。
            resetIdleSession(IDLE_SESSION_KEY);
          }
          // probe failed：保留过期时间，下面的 watchIdleSession 会立刻判定过期并登出。
        }
      }

      if (cancelled || generation !== armGeneration) return;
      if (started && !fromSignInEvent) return;
      stopIdle?.();
      started = true;
      stopIdle = watchIdleSession(IDLE_SESSION_KEY, expire, undefined, report);
    };

    void arm(false);
    const onSignedIn = () => {
      void arm(true);
    };
    const onVisible = () => {
      if (!started && document.visibilityState === "visible") void arm(false);
    };
    window.addEventListener(SIGNED_IN_EVENT, onSignedIn);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      armGeneration += 1;
      window.removeEventListener(SIGNED_IN_EVENT, onSignedIn);
      document.removeEventListener("visibilitychange", onVisible);
      stopIdle?.();
    };
  }, []);
}
