"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { IDLE_SESSION_KEY, clearIdleSession, resetIdleSession, signalIdleLogout } from "./idle";
import { fetchSessionStatus, fetchSessionStatusWithRetry } from "./session-status";
import { SIGNED_IN_EVENT, logoutEverywhere } from "./use-idle-session";

/**
 * 按需加载浏览器认证客户端。
 * 静态导入会把 @supabase/ssr 和整份 supabase-js 打进每个公开页面的首屏脚本。
 * Passkey 登录仍需要浏览器客户端；导航栏的已登录状态改由 /auth/session 提供。
 */
function loadAuthBrowser() {
  return import("./browser").then((mod) => mod.getAuthBrowser());
}

type AuthBrowser = Awaited<ReturnType<typeof loadAuthBrowser>>;

const ACTIVITY_FAILURE = "登录已完成，但空闲保护未能启动，请重试。";

function authErrorMessage(code: string) {
  if (code === "access") return "此账号没有管理权限。";
  if (code === "activity") return ACTIVITY_FAILURE;
  return "登录链接无效或已过期，请重新获取。";
}

async function refreshStoredSession(db: AuthBrowser) {
  try {
    return await db.auth.refreshSession();
  } catch {
    return { error: new Error("refresh") };
  }
}

function postActivity() {
  return fetch("/auth/activity", {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
  });
}

/**
 * Passkey 验证返回后，第一枚访问令牌可能还没有带时间戳的 amr（声明还没读到，或 Cookie 还没被这次请求带上）。
 * 先刷新一次会话，让 Auth 按已提交的 passkey 声明重签令牌，再上报活动。
 * 第一次仍是 401 时再刷新并重试一次。已经超时的会话刷新也不会更新 amr 时间，服务端仍会拒绝。
 */
async function postPasskeyActivity(db: AuthBrowser) {
  await refreshStoredSession(db);
  const first = await postActivity();
  if (first.status !== 401) return first;
  const refreshed = await refreshStoredSession(db);
  if (refreshed.error) return first;
  return postActivity();
}

/** 在全站导航同步会话并校验管理入口。空闲计时不在这里。 */
export function useNavbarAuth() {
  const router = useRouter();
  const authRevision = useRef(0);
  const [signedIn, setSignedIn] = useState(false);
  const [owner, setOwner] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function applySessionStatus(status: { signedIn: boolean; owner: boolean }, revision: number) {
    if (revision !== authRevision.current) return false;
    setSignedIn(status.signedIn);
    setOwner(status.owner);
    if (!status.signedIn) clearIdleSession(IDLE_SESSION_KEY);
    return true;
  }

  async function refreshAuthState() {
    const revision = ++authRevision.current;
    const status = await fetchSessionStatus();
    if (!status) return null;
    if (!applySessionStatus(status, revision)) return null;
    return status;
  }

  useEffect(() => {
    let cancelled = false;
    const revision = ++authRevision.current;
    const queryError = new URLSearchParams(window.location.search).get("authError");
    if (queryError)
      queueMicrotask(() => {
        if (!cancelled) setError(authErrorMessage(queryError));
      });
    void fetchSessionStatusWithRetry(() => cancelled || revision !== authRevision.current).then((status) => {
      if (cancelled || !status) return;
      applySessionStatus(status, revision);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  /** 按键直接调用 Passkey，验证成功后进入管理区。 */
  async function signIn() {
    setBusy(true);
    setError("");
    // 本地开发环境免密直接登录，生产环境保持 Passkey 验证
    if (process.env.NODE_ENV === "development") {
      window.location.replace("/auth/dev-login");
      return;
    }

    try {
      const db = await loadAuthBrowser();
      const { data, error } = await db.auth.signInWithPasskey();
      if (error) {
        setError(
          error.code === "passkey_disabled"
            ? "Passkey 登录尚未启用，请先完成站点配置。"
            : "未完成 Passkey 验证，请重试或使用已绑定凭证的设备。",
        );
        return;
      }
      if (data.user) {
        resetIdleSession(IDLE_SESSION_KEY);
        // 先刷新令牌并写下服务端活动 Cookie，再进入管理区，避免 proxy 把刚登录的会话当成缺失活动而登出。
        const activity = await postPasskeyActivity(db);
        if (!activity.ok) {
          setError(ACTIVITY_FAILURE);
          if (activity.status === 401) {
            signalIdleLogout(IDLE_SESSION_KEY);
            logoutEverywhere("/?authError=activity");
            return;
          }
          // 非 401（如 503）：会话 Cookie 已在，但活动 Cookie 没写上。仍同步导航栏并启动空闲计时，不进管理区。
          window.dispatchEvent(new Event(SIGNED_IN_EVENT));
          await refreshAuthState();
          return;
        }
        // 软导航不会重挂根布局。已经挂上的 IdleSession 靠这个信号才开始计时。
        window.dispatchEvent(new Event(SIGNED_IN_EVENT));
        await refreshAuthState();
      }
      router.replace("/manage");
      router.refresh();
    } catch {
      setError("无法连接登录服务，请检查网络和浏览器是否支持 Passkey。");
    } finally {
      setBusy(false);
    }
  }

  return { signedIn, owner, busy, error, signIn };
}
