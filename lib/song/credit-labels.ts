import type { SongCreditRole } from "@/lib/types/song";
import { FORM_MANAGED_ROLES } from "@/lib/credits/roles";

/** 歌曲详情演职分区标题；artist 用「演唱」而非字典「艺人」。 */
export const SONG_CREDIT_SECTION_LABELS: Record<SongCreditRole, string> = {
  artist: "演唱",
  composer: "作曲",
  lyricist: "作词",
  arranger: "编曲",
  producer: "制作人",
  featured: "合唱",
};

/** 歌曲详情 credits 展示顺序（与 credit_roles.sort_order／FORM_MANAGED_ROLES.music 一致）。 */
export const SONG_CREDIT_ROLE_ORDER: readonly SongCreditRole[] = FORM_MANAGED_ROLES.music as readonly SongCreditRole[];
