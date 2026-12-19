"use client";

import ContextualBackLink, { type BackLinkRule } from "@/components/ContextualBackLink";

const SONG_BACK_RULES: readonly BackLinkRule[] = [
  { bases: ["/search"], label: "返回搜索页" },
  { bases: ["/albums"], label: "返回专辑" },
  { bases: ["/music"], label: "返回歌曲" },
  { bases: ["/people"], label: "返回人物" },
];

/** 歌曲详情返回：优先搜索／来源专辑／歌曲／人物，否则音乐目录。 */
export default function SongBackLink() {
  return <ContextualBackLink rules={SONG_BACK_RULES} fallback={{ href: "/albums", label: "返回音乐列表" }} />;
}
