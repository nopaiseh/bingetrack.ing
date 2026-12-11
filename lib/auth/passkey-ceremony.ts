"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * 仅用于浏览器内 WebAuthn 仪式的短暂客户端。
 * persistSession:false，会话只留在内存，不写入浏览器 Cookie。
 * 拿到 access/refresh token 后交给服务端 setSession。
 */
export function createPasskeyCeremonyClient(): SupabaseClient {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      experimental: { passkey: true },
    },
  });
}
