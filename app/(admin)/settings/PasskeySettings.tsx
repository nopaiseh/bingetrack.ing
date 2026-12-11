"use client";

import { useState } from "react";
import StatusModal from "../manage/StatusModal";
import {
  beginPasskeyReauthentication,
  beginPasskeyRegistration,
  createAgentLoginLink,
  deletePasskeyAfterReauth,
  finishPasskeyRegistration,
  renamePasskey,
  type PasskeyKey,
} from "./actions";

type Key = PasskeyKey;

async function runBrowserRegistration(challengeId: string, options: unknown) {
  const webauthn = await import("@/lib/auth/webauthn-browser");
  if (!webauthn.browserSupportsWebAuthn()) throw new Error("unsupported");
  const publicKey = webauthn.deserializeCredentialCreationOptions(options as never);
  const { data: credential, error } = await webauthn.createCredential({ publicKey });
  if (error || !credential) throw error ?? new Error("create");
  return {
    challengeId,
    credential: webauthn.serializeCredentialCreationResponse(credential),
  };
}

async function runBrowserAuthentication(challengeId: string, options: unknown) {
  const webauthn = await import("@/lib/auth/webauthn-browser");
  if (!webauthn.browserSupportsWebAuthn()) throw new Error("unsupported");
  const publicKey = webauthn.deserializeCredentialRequestOptions(options as never);
  const { data: credential, error } = await webauthn.getCredential({ publicKey });
  if (error || !credential) throw error ?? new Error("get");
  return {
    challengeId,
    credential: webauthn.serializeCredentialRequestResponse(credential),
  };
}

/** 管理本人凭证；删除前重新验证并保留最后一个凭证，降低误锁账号风险。 */
export default function PasskeySettings({ initialKeys, initialError }: { initialKeys: Key[]; initialError: string }) {
  const [keys, setKeys] = useState(initialKeys);
  const [message, setMessage] = useState<{ id: number; text: string; tone: "success" | "error" }>({
    id: 0,
    text: initialError,
    tone: "error",
  });
  const [busy, setBusy] = useState(false);
  const [agentLink, setAgentLink] = useState("");
  const [generatingLink, setGeneratingLink] = useState(false);
  /** 递增 id 让相同文案的连续结果也会重新弹出通知。 */
  const notify = (text: string, tone: "success" | "error") =>
    setMessage((previous) => ({ id: previous.id + 1, text, tone }));
  /** 生成用完即焚的 Agent 一次性登录链接并尝试自动复制到剪贴板。 */
  async function generateAgentLink() {
    setGeneratingLink(true);
    notify("", "error");
    try {
      const result = await createAgentLoginLink();
      if (result.error || !result.url) {
        notify(result.error || "生成一次性登录链接失败。", "error");
        return;
      }
      setAgentLink(result.url);
      const copied = await navigator.clipboard
        ?.writeText(result.url)
        .then(() => true)
        .catch(() => false);
      notify(
        copied ? "已生成并复制一次性登录链接（仅限点击 1 次）。" : "一次性登录链接已生成，请手动复制。",
        "success",
      );
    } catch {
      notify("生成一次性登录链接失败，请重试。", "error");
    } finally {
      setGeneratingLink(false);
    }
  }
  /** 复制当前已生成的 Agent 一次性登录链接。 */
  async function copyAgentLink() {
    if (!agentLink) return;
    const copied = await navigator.clipboard
      ?.writeText(agentLink)
      .then(() => true)
      .catch(() => false);
    notify(
      copied ? "一次性登录链接已复制到剪贴板。" : "无法自动复制，请直接选中输入框内容复制。",
      copied ? "success" : "error",
    );
  }
  /** 执行凭证变更并刷新列表，任何失败都保留当前页面。 */
  async function run(operation: () => Promise<Key[] | null>) {
    setBusy(true);
    notify("", "error");
    try {
      const next = await operation();
      if (!next) {
        notify("操作未完成，请重试；如取消了设备验证，凭证不会被更改。", "error");
        return;
      }
      setKeys(next);
      notify("凭证已更新。", "success");
    } catch {
      notify("操作未完成，请重试；如取消了设备验证，凭证不会被更改。", "error");
    } finally {
      setBusy(false);
    }
  }
  /** 唤起操作系统创建新凭证。 */
  async function add() {
    await run(async function register() {
      const challenge = await beginPasskeyRegistration();
      if (challenge.error || !challenge.challengeId || challenge.options == null) return null;
      const finished = await runBrowserRegistration(challenge.challengeId, challenge.options);
      const result = await finishPasskeyRegistration(finished);
      if (result.error || !result.keys) return null;
      return result.keys;
    });
  }
  /** 重新验证当前账号后删除指定凭证。 */
  async function remove(key: Key) {
    if (keys.length < 2 || !window.confirm(`移除「${key.friendly_name || "Passkey"}」？请确认另一个凭证可以使用。`))
      return;
    await run(async function revoke() {
      const challenge = await beginPasskeyReauthentication();
      if (challenge.error || !challenge.challengeId || challenge.options == null) return null;
      const assertion = await runBrowserAuthentication(challenge.challengeId, challenge.options);
      const result = await deletePasskeyAfterReauth({ ...assertion, passkeyId: key.id });
      if (result.error || !result.keys) return null;
      return result.keys;
    });
  }
  /** 用表单提供的名称更新凭证标签。 */
  async function rename(form: FormData) {
    const friendlyName = String(form.get("name") ?? "").trim();
    if (!friendlyName || friendlyName.length > 120) {
      notify("凭证名称应为 1–120 个字符。", "error");
      return;
    }
    await run(async function update() {
      const result = await renamePasskey({
        passkeyId: String(form.get("id")),
        friendlyName,
      });
      if (result.error || !result.keys) return null;
      return result.keys;
    });
  }

  return (
    <div un-space="y-6">
      <div un-flex="~ wrap" un-items="center" un-justify="between" un-gap="4">
        <h2 className="admin-section-title" un-text="xl white" un-font="semibold">
          已绑定凭证{" "}
          <span un-text="sm fg-muted" un-font="normal">
            {keys.length}
          </span>
        </h2>
        <button type="button" onClick={add} disabled={busy} className="admin-primary">
          {busy ? "处理中…" : "添加 Passkey"}
        </button>
      </div>
      {message.text && <StatusModal key={message.id} tone={message.tone} message={message.text} />}
      {!keys.length && (
        <p className="surface-panel" un-p="x-6 y-16" un-text="center sm fg-secondary" un-rounded="2xl">
          尚未绑定凭证。添加后即可使用 Passkey 登录。
        </p>
      )}
      <ul un-grid="~" un-gap="5" un-lg="grid-cols-2">
        {keys.map(
          /* 每个凭证提供独立名称表单和移除操作。 */ (key) => (
            <li
              key={key.id}
              className="surface-card"
              un-p="5"
              un-space="y-4"
              un-border="~ white/10"
              un-rounded="2xl"
              un-sm="p-6"
            >
              <div un-flex="~" un-items="center" un-gap="3">
                <span
                  un-inline-flex="~"
                  un-items="center"
                  un-justify="center"
                  un-shrink="0"
                  un-size="10"
                  un-text="[var(--accent-light)]"
                  un-bg="[var(--accent-soft)]"
                  un-border="~ [var(--accent-border)]"
                  un-rounded="xl"
                >
                  <span className="i-material-symbols-key-rounded" un-size="5" aria-hidden="true" />
                </span>
                <div un-min="w-0">
                  <p un-text="white" un-font="medium" un-truncate="~">
                    {key.friendly_name || "Passkey"}
                  </p>
                  <p un-text="xs fg-muted" un-font="mono">
                    创建于 {key.created_at.slice(0, 10)}
                    {key.last_used_at ? ` · 最后使用 ${key.last_used_at.slice(0, 10)}` : " · 尚未使用"}
                  </p>
                </div>
              </div>
              <form action={rename} un-flex="~ wrap" un-items="end" un-gap="3">
                <input type="hidden" name="id" value={key.id} />
                <label un-basis="full" un-min="w-0">
                  凭证名称
                  <input name="name" defaultValue={key.friendly_name || "Passkey"} maxLength={120} required />
                </label>
                <button disabled={busy} type="submit">
                  重命名
                </button>
                <button
                  className="admin-danger"
                  type="button"
                  disabled={busy || keys.length < 2}
                  onClick={/* 传入当前凭证并请求重新验证。 */ () => remove(key)}
                >
                  移除
                </button>
              </form>
              {keys.length < 2 && <p un-text="xs fg-muted">请先添加备用凭证，再移除这个凭证。</p>}
            </li>
          ),
        )}
      </ul>
      <section className="surface-card" un-p="5" un-space="y-4" un-border="~ white/10" un-rounded="2xl" un-sm="p-6">
        <div un-flex="~ wrap" un-items="center" un-justify="between" un-gap="4">
          <div un-space="y-1">
            <h2 className="admin-section-title" un-text="xl white" un-font="semibold">
              Agent 临时登录链接
            </h2>
            <p un-text="sm fg-muted">
              供无法调用本地硬件 Passkey 的 Grok Bot 云端浏览器登录。每次生成的链接只能验证 1 次（1
              小时内有效）。打开后要点击「Continue / 继续登录」才会进入管理台，闲置 30 分钟自动登出。
            </p>
          </div>
          <button
            type="button"
            onClick={generateAgentLink}
            disabled={generatingLink || busy}
            className="admin-primary"
            un-shrink="0"
          >
            {generatingLink ? "生成中…" : "生成一次性登录链接"}
          </button>
        </div>
        {agentLink && (
          <div un-flex="~ wrap" un-items="end" un-gap="3" un-p="t-2">
            <label un-flex="1" un-min="w-0">
              一次性登录链接（用完即失效）
              <input
                type="text"
                readOnly
                value={agentLink}
                onFocus={(event) => event.currentTarget.select()}
                un-text="xs"
                un-font="mono"
              />
            </label>
            <button type="button" onClick={copyAgentLink}>
              复制链接
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
