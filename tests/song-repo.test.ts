import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn());
const withRetrySpy = vi.hoisted(() => vi.fn());

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/public-server", () => ({
  getSupabasePublicServer: () => ({
    rpc,
  }),
}));
vi.mock("@/lib/functions/retry", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/functions/retry")>();
  return {
    ...actual,
    withRetry: <T>(fn: () => Promise<T>, options?: Parameters<typeof actual.withRetry>[1]) => {
      withRetrySpy(options);
      return actual.withRetry(fn, { initialDelayMs: 1, maxDelayMs: 1, ...options });
    },
  };
});

import { getSongDetail } from "@/lib/functions/song-repo";

const songId = "50000000-0000-4000-8000-000000000021";
const songPayload = {
  id: songId,
  title: "夜航序曲",
  alternate_title: null,
  duration_seconds: 210,
  release_date: "2024-05-20",
  summary: null,
  cover_url: null,
  genres: [],
  languages: [],
  series: [],
  credits: {},
  albums: [],
  related: [],
  tracking: null,
};

describe("getSongDetail", () => {
  beforeEach(() => {
    rpc.mockReset();
    withRetrySpy.mockReset();
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("瞬时错误通过 withRetry 重试后成功返回", async () => {
    rpc
      .mockResolvedValueOnce({ data: null, error: { status: 503, message: "Service Unavailable" } })
      .mockResolvedValueOnce({ data: songPayload, error: null });

    const detail = await getSongDetail(songId);
    expect(detail?.id).toBe(songId);
    expect(detail?.title).toBe("夜航序曲");
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(withRetrySpy).toHaveBeenCalledOnce();
  });

  it("歌曲不存在（P0002）时返回 null 且不重试", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: "P0002", message: "Song not found" } });

    expect(await getSongDetail(songId)).toBeNull();
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("statement_timeout (57014) 不重试并直接上抛", async () => {
    const timeout = { code: "57014", message: "canceling statement due to statement timeout" };
    rpc.mockResolvedValueOnce({ data: null, error: timeout });

    await expect(getSongDetail(songId)).rejects.toEqual(timeout);
    expect(rpc).toHaveBeenCalledTimes(1);
  });
});
