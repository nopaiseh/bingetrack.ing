"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { IDLE_SESSION_KEY, clearIdleSession, resetIdleSession, signalIdleLogout } from "./idle";
import { fetchSessionStatus, fetchSessionStatusWithRetry } from "./session-status";
import { SIGNED_IN_EVENT, logoutEverywhere } from "./use-idle-session";

/**
 * 按需加载 Passkey 仪式客户端（内存会话，不写 Cookie）。
 * 静态导入会把 supabase-js 打进每个公开页面的首屏脚本。
 */
function loadPasskeyCeremony() {
  return import("./passkey-ceremony").then((mod) => mod.createPasskeyCeremonyClient());
}

const ACTIVITY_FAILURE = "登录已完成，但空闲保护未能启动，请重试。";

function authErrorMessage(code: string) {
  if (code === "access") return "此账号没有管理权限。";
  if (code === "activity") return ACTIVITY_FAILURE;
  return "登录链接无效或已过期，请重新获取。";
}

function postActivity() {
  return fetch("/auth/activity", {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
  });
}

/** 把仪式得到的令牌交给服务端写入 HttpOnly 会话 Cookie。 */
async function persistPasskeySession(accessToken: string, refreshToken: string) {
  return fetch("/auth/passkey", {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ access_token: accessToken, refresh_token: refreshToken }),
  });
}

/**
 * Passkey 验证后先把令牌交给服务端 setSession（并尽量写好活动 Cookie），
 * 再上报 /auth/activity。第一次 401 时再试一次活动上报。
 */
async function establishPasskeySession(accessToken: string, refreshToken: string) {
  const persisted = await persistPasskeySession(accessToken, refreshToken);
  if (!persisted.ok) return persisted;
  const first = await postActivity();
  if (first.status !== 401) return first;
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
      const db = await loadPasskeyCeremony();
      const { data, error } = await db.auth.signInWithPasskey();
      if (error) {
        setError(
          error.code === "passkey_disabled"
            ? "Passkey 登录尚未启用，请先完成站点配置。"
            : "未完成 Passkey 验证，请重试或使用已绑定凭证的设备。",
        );
        return;
      }
      const session = data.session;
      if (!data.user || !session?.access_token || !session.refresh_token) {
        setError("未完成 Passkey 验证，请重试或使用已绑定凭证的设备。");
        return;
      }
      resetIdleSession(IDLE_SESSION_KEY);
      const activity = await establishPasskeySession(session.access_token, session.refresh_token);
      if (!activity.ok) {
        setError(ACTIVITY_FAILURE);
        if (activity.status === 401) {
          signalIdleLogout(IDLE_SESSION_KEY);
          logoutEverywhere("/?authError=activity");
          return;
        }
        // 非 401（如 503）：会话 Cookie 可能已在，但活动 Cookie 没写上。仍同步导航栏并启动空闲计时，不进管理区。
        window.dispatchEvent(new Event(SIGNED_IN_EVENT));
        await refreshAuthState();
        return;
      }
      // 软导航不会重挂根布局。已经挂上的 IdleSession 靠这个信号才开始计时。
      window.dispatchEvent(new Event(SIGNED_IN_EVENT));
      await refreshAuthState();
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
