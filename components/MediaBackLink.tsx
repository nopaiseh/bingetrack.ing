"use client";

import ContextualBackLink, { type BackLinkRule } from "@/components/ContextualBackLink";
import { publicMediaTypeLabel, type PublicMediaType } from "@/lib/media-types";

export { BackLink, DefaultMediaBackLink, isSafeInternalFrom } from "@/components/BackLink";

const MEDIA_BACK_RULES: readonly BackLinkRule[] = [
  { bases: ["/search"], label: "返回搜索页" },
  { bases: ["/music"], label: "返回歌曲" },
  { bases: ["/people"], label: "返回人物" },
];

/** 站内搜索／歌曲／人物来源返回；其余回退对应媒体目录。 */
export default function MediaBackLink({ type }: { type: PublicMediaType }) {
  return (
    <ContextualBackLink
      rules={MEDIA_BACK_RULES}
      fallback={{ href: `/${type}`, label: `返回${publicMediaTypeLabel(type)}列表` }}
    />
  );
}
