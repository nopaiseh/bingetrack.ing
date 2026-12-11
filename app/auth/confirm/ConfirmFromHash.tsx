"use client";

import { useEffect, useState } from "react";
import { ConfirmContinueForm } from "@/app/auth/confirm/ConfirmContinueForm";
import { readConfirmHash, type ConfirmNext, type ConfirmType } from "@/lib/auth/confirm-link";

type ReadyCredentials = { tokenHash: string; type: ConfirmType; next: ConfirmNext };

/**
 * Strict Mode 会挂载 → 清理 → 再挂载。第一次就把 hash 清掉后，第二次不能再读空 hash。
 * 模块级缓存保住已解析的凭证，直到成功写入 state。
 * 若地址栏又出现新的 hash（下一次打开链接），优先读 live hash，不沿用旧缓存。
 */
let retainedCredentials: ReadyCredentials | false | null = null;

/** 测试用：重置模块级缓存，避免用例之间串扰。 */
export function resetConfirmFromHashRetentionForTests() {
  retainedCredentials = null;
}

function takeHashCredentials(): ReadyCredentials | false {
  const { hash, pathname, search } = window.location;
  if (hash.length > 1) {
    window.history.replaceState(window.history.state, "", `${pathname}${search}`);
    const parsed = readConfirmHash(hash);
    retainedCredentials = parsed.ok ? { tokenHash: parsed.tokenHash, type: parsed.type, next: parsed.next } : false;
    return retainedCredentials;
  }
  if (retainedCredentials !== null) return retainedCredentials;
  return false;
}

/**
 * 查询串没有凭证时，从 location.hash 读取一次性登录参数。
 * 立刻用 history.replaceState 清掉 hash，再交给表单 POST 验证，
 * 保证 token 从不出现在服务器请求 URL 里。
 */
export function ConfirmFromHash() {
  const [ready, setReady] = useState<ReadyCredentials | null>(null);

  useEffect(() => {
    let cancelled = false;
    const taken = takeHashCredentials();
    if (taken === false) {
      window.location.replace("/?authError=link");
      return;
    }

    // 异步写入 state，避免在 effect 里同步 setState（react-hooks/set-state-in-effect）。
    // Strict Mode 清理会取消本次 timer；再挂载时从 retainedCredentials 重读，不会丢凭证。
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      setReady(taken);
      retainedCredentials = null;
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  if (!ready) {
    return (
      <p un-max="w-md" un-m="x-auto t-3" un-text="sm fg-muted" un-leading="6">
        正在读取登录凭证…
      </p>
    );
  }

  return (
    <>
      <p un-max="w-md" un-m="x-auto t-3" un-text="sm fg-muted" un-leading="6">
        继续后才会验证这封一次性登录链接。
      </p>
      <ConfirmContinueForm tokenHash={ready.tokenHash} type={ready.type} next={ready.next} />
    </>
  );
}
