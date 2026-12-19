"use client";

import ContextualBackLink, { type BackLinkRule } from "@/components/ContextualBackLink";

const PERSON_BACK_RULES: readonly BackLinkRule[] = [
  { bases: ["/search"], label: "返回搜索页" },
  { bases: ["/music"], label: "返回歌曲" },
  { bases: ["/albums", "/movies", "/shows", "/books"], label: "返回作品" },
];

/** 人物页返回：优先搜索或来源歌曲／媒体详情，否则搜索页。 */
export default function PersonBackLink() {
  return <ContextualBackLink rules={PERSON_BACK_RULES} fallback={{ href: "/search", label: "返回搜索页" }} />;
}
