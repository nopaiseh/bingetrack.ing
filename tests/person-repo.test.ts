import { beforeEach, describe, expect, it, vi } from "vitest";

const maybeSingle = vi.hoisted(() => vi.fn());
const rpc = vi.hoisted(() => vi.fn());
const withRetrySpy = vi.hoisted(() => vi.fn());

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/public-server", () => ({
  getSupabasePublicServer: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle,
        }),
      }),
    }),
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

import { getPersonDetail } from "@/lib/functions/person-repo";

const personId = "40000000-0000-4000-8000-000000000004";
const worksPayload = {
  person_id: personId,
  film_tv: [],
  music: { albums: [], songs: [] },
  books: [],
};

describe("getPersonDetail", () => {
  beforeEach(() => {
    maybeSingle.mockReset();
    rpc.mockReset();
    withRetrySpy.mockReset();
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("people 查询与 get_person_works RPC 并行发起", async () => {
    let resolvePerson!: (value: { data: unknown; error: null }) => void;
    const personPromise = new Promise<{ data: unknown; error: null }>((resolve) => {
      resolvePerson = resolve;
    });
    maybeSingle.mockReturnValueOnce(personPromise);
    rpc.mockResolvedValueOnce({ data: worksPayload, error: null });

    const pending = getPersonDetail(personId);
    // 在 people 查询尚未返回时，get_person_works 已被并行调用。
    expect(rpc).toHaveBeenCalledWith("get_person_works", { p_person_id: personId });

    resolvePerson({
      data: { id: personId, name: "测试艺人", alternate_name: "Test Artist" },
      error: null,
    });

    const detail = await pending;
    expect(detail).toMatchObject({
      id: personId,
      name: "测试艺人",
      alternate_name: "Test Artist",
    });
    expect(withRetrySpy).toHaveBeenCalledOnce();
  });

  it("瞬时错误通过 withRetry 重试后成功返回", async () => {
    maybeSingle
      .mockResolvedValueOnce({ data: null, error: { status: 504, message: "Gateway Timeout" } })
      .mockResolvedValueOnce({
        data: { id: personId, name: "测试艺人", alternate_name: null },
        error: null,
      });
    rpc.mockResolvedValue({ data: worksPayload, error: null });

    const detail = await getPersonDetail(personId);
    expect(detail?.id).toBe(personId);
    expect(maybeSingle).toHaveBeenCalledTimes(2);
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it("人物不存在或 RPC 返回 P0002 时返回 null 且不重试", async () => {
    maybeSingle.mockResolvedValueOnce({ data: null, error: null });
    rpc.mockResolvedValueOnce({ data: null, error: { code: "P0002", message: "Person not found" } });

    expect(await getPersonDetail(personId)).toBeNull();
    expect(maybeSingle).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("statement_timeout (57014) 不重试并直接上抛", async () => {
    const timeout = { code: "57014", message: "canceling statement due to statement timeout" };
    maybeSingle.mockResolvedValueOnce({ data: { id: personId, name: "测试艺人", alternate_name: null }, error: null });
    rpc.mockResolvedValueOnce({ data: null, error: timeout });

    await expect(getPersonDetail(personId)).rejects.toEqual(timeout);
    expect(rpc).toHaveBeenCalledTimes(1);
  });
});
