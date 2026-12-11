"use client";

import { useIdleSession } from "@/lib/auth/use-idle-session";

/**
 * 全站空闲登出。必须挂在 HideOnAdmin 之外，否则 /manage 和 /settings 卸掉导航栏后计时也会停止。
 * 是否已登录由客户端请求 /auth/session 决定，不读浏览器可读 Cookie，也不订阅浏览器 supabase 会话。
 */
export default function IdleSession() {
  useIdleSession();
  return null;
}
