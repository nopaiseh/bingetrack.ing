import type { DbMediaType } from "@/lib/media-types";

/** 与 public.credit_roles 种子 code 对齐（按 code 字典序另有 pgTAP／vitest 同步测试）。 */
export const CREDIT_ROLE_CODES = [
  "actor",
  "director",
  "writer",
  "voice_actor",
  "host",
  "guest",
  "author",
  "artist",
  "composer",
  "lyricist",
  "arranger",
  "producer",
  "featured",
] as const;

export type CreditRoleCode = (typeof CREDIT_ROLE_CODES)[number];

/**
 * 各媒体类型下，管理表单负责（会整体替换）的角色。
 * 不在此列表中的字典角色（如 writer／host）保存时原样保留。
 */
export const FORM_MANAGED_ROLES: Record<DbMediaType, readonly CreditRoleCode[]> = {
  movie: ["actor", "director"],
  tv_show: ["actor", "director"],
  tv_season: [],
  tv_episode: [],
  album: ["artist", "producer"],
  music: ["artist", "composer", "lyricist", "arranger", "producer", "featured"],
  book: ["author"],
};
