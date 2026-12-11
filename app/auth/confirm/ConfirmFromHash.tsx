"use client";

import { useEffect, useRef, useState } from "react";
import { ConfirmContinueForm } from "@/app/auth/confirm/ConfirmContinueForm";
import { readConfirmHash, type ConfirmNext, type ConfirmQuery, type ConfirmType } from "@/lib/auth/confirm-params";

type ReadyCredentials = { tokenHash: string; type: ConfirmType; next: ConfirmNext };

/**
 * 查询串没有凭证时，从 location.hash 读取一次性登录参数。
 * 立刻用 history.replaceState 清掉 hash，再交给表单 POST 验证，
 * 保证 token 从不出现在服务器请求 URL 里。
 *
 * Strict Mode 会 effect → cleanup → effect：第一次清掉 hash 后，用 useRef
 * 保住解析结果，第二次直接复用，避免误跳 /?authError=link；也不重复准备提交。
 */
export function ConfirmFromHash() {
  const parsedRef = useRef<ConfirmQuery | null>(null);
  const [ready, setReady] = useState<ReadyCredentials | null>(null);

  useEffect(() => {
    let cancelled = false;

    if (parsedRef.current === null) {
      const { hash, pathname, search } = window.location;
      window.history.replaceState(window.history.state, "", `${pathname}${search}`);
      parsedRef.current = readConfirmHash(hash);
    }

    const parsed = parsedRef.current;
    if (!parsed.ok) {
      window.location.replace("/?authError=link");
      return;
    }

    // 异步写入 state，避免在 effect 里同步 setState（react-hooks/set-state-in-effect）。
    // cleanup 会取消本次 timer；Strict Mode 再跑 effect 时复用 parsedRef，只准备一次表单。
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      setReady({ tokenHash: parsed.tokenHash, type: parsed.type, next: parsed.next });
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
