import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { CREDIT_ROLE_CODES, FORM_MANAGED_ROLES } from "@/lib/credits/roles";
import { SONG_CREDIT_ROLE_ORDER } from "@/lib/song/credit-labels";
import { buildCreditsPayload } from "@/lib/admin/credits-payload";

/** 与 supabase/tests/credits_pk_and_replace.test.sql 中 array_agg(code order by code) 对齐。 */
const SORTED_CREDIT_ROLE_CODES = [
  "actor",
  "arranger",
  "artist",
  "author",
  "composer",
  "director",
  "featured",
  "guest",
  "host",
  "lyricist",
  "producer",
  "voice_actor",
  "writer",
] as const;

describe("CREDIT_ROLE_CODES sync", () => {
  it("matches the sorted credit_roles seed list used by pgTAP", () => {
    expect([...CREDIT_ROLE_CODES].sort()).toEqual([...SORTED_CREDIT_ROLE_CODES]);
  });

  it("exposes thirteen roles", () => {
    expect(CREDIT_ROLE_CODES).toHaveLength(13);
  });
});

describe("FORM_MANAGED_ROLES", () => {
  it("keeps writer/voice_actor/host/guest out of film/tv form scope", () => {
    expect(FORM_MANAGED_ROLES.movie).toEqual(["actor", "director"]);
    expect(FORM_MANAGED_ROLES.tv_show).toEqual(["actor", "director"]);
    expect(FORM_MANAGED_ROLES.movie).not.toContain("writer");
    expect(FORM_MANAGED_ROLES.tv_show).not.toContain("host");
  });

  it("aligns music form scope with song credit display order", () => {
    expect(FORM_MANAGED_ROLES.music).toEqual([...SONG_CREDIT_ROLE_ORDER]);
  });
});

describe("buildCreditsPayload", () => {
  it("returns form-managed roles for the media type", () => {
    const { credits, roles } = buildCreditsPayload("movie", {
      actors: [{ id: null, name: "甲", character: null }],
      directors: [{ id: null, name: "乙" }],
    });
    expect(roles).toEqual(["actor", "director"]);
    expect(credits.map((c) => c.role)).toEqual(["actor", "director"]);
  });
});
