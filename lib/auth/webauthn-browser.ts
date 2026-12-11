"use client";

/**
 * WebAuthn 序列化助手：只做浏览器仪式，不碰会话 Cookie。
 * 从 auth-js 深路径导入，避免再挂一份会写 Cookie 的 createBrowserClient。
 */
export {
  browserSupportsWebAuthn,
  createCredential,
  deserializeCredentialCreationOptions,
  deserializeCredentialRequestOptions,
  getCredential,
  serializeCredentialCreationResponse,
  serializeCredentialRequestResponse,
} from "@supabase/auth-js/dist/module/lib/webauthn";
