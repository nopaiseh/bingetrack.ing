"use client";

import { useEffect, useState } from "react";
import { ConfirmContinueForm } from "@/app/auth/confirm/ConfirmContinueForm";
import { readConfirmHash, type ConfirmNext, type ConfirmType } from "@/lib/auth/confirm-link";

type ReadyCredentials = { tokenHash: string; type: ConfirmType; next: ConfirmNext };

/**
 * 查询串没有凭证时，从 location.hash 读取一次性登录参数。
 * 立刻用 history.replaceState 清掉 hash，再交给表单 POST 验证，
 * 保证 token 从不出现在服务器请求 URL 里。
 */
export function ConfirmFromHash() {
  const [ready, setReady] = useState<ReadyCredentials | null>(null);

  useEffect(() => {
    const { hash, pathname, search } = window.location;
    window.history.replaceState(window.history.state, "", `${pathname}${search}`);

    const parsed = readConfirmHash(hash);
    if (!parsed.ok) {
      window.location.replace("/?authError=link");
      return;
    }

    // 异步写入 state，避免在 effect 里同步 setState（react-hooks/set-state-in-effect）。
    const timer = window.setTimeout(() => {
      setReady({ tokenHash: parsed.tokenHash, type: parsed.type, next: parsed.next });
    }, 0);
    return () => window.clearTimeout(timer);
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
