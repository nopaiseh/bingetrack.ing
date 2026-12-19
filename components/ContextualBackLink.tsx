"use client";

import { useSearchParams } from "next/navigation";
import { BackLink, isSafeInternalFrom } from "@/components/BackLink";

export type BackLinkRule = {
  bases: readonly string[];
  label: string;
};

/** 根据 URL `from` 参数按优先级匹配站内返回入口；未命中时回退到默认返回链接。 */
export default function ContextualBackLink({
  rules,
  fallback,
}: {
  rules: readonly BackLinkRule[];
  fallback: { href: string; label: string };
}) {
  const from = useSearchParams().get("from");
  for (const rule of rules) {
    if (isSafeInternalFrom(from, ...rule.bases)) {
      return <BackLink href={from} label={rule.label} />;
    }
  }
  return <BackLink href={fallback.href} label={fallback.label} />;
}
