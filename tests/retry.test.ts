import { describe, expect, it, vi } from "vitest";
import {
  isStatementTimeoutError,
  isTransientError,
  shouldRetryMediaCountError,
  withRetry,
} from "@/lib/functions/retry";
import { MediaRepositoryError } from "@/lib/functions/media-repo";
import { attachDbErrorStatus } from "@/lib/report-error";

describe("isTransientError", () => {
  it("识别 504 Gateway Timeout 错误", () => {
    expect(isTransientError({ message: "Gateway Timeout" })).toBe(true);
    expect(isTransientError({ status: 504 })).toBe(true);
    expect(isTransientError({ code: "504" })).toBe(true);
    expect(isTransientError(new MediaRepositoryError("fetch media list", { message: "Gateway Timeout" }))).toBe(true);
  });

  it("识别 502 Bad Gateway 和 503 Service Unavailable", () => {
    expect(isTransientError({ message: "Bad Gateway" })).toBe(true);
    expect(isTransientError({ status: 502 })).toBe(true);
    expect(isTransientError({ message: "Service Unavailable" })).toBe(true);
    expect(isTransientError({ status: 503 })).toBe(true);
  });

  it("识别网络与连接故障（ETIMEDOUT, ECONNRESET, fetch failed）", () => {
    expect(isTransientError(new Error("fetch failed"))).toBe(true);
    expect(isTransientError({ code: "ETIMEDOUT" })).toBe(true);
    expect(isTransientError({ code: "ECONNRESET" })).toBe(true);
    expect(isTransientError(new Error("socket hang up"))).toBe(true);
  });

  it("不把 code 57014 当作瞬时错误", () => {
    expect(isTransientError({ code: "57014", message: "canceling statement due to statement timeout" })).toBe(false);
    expect(
      isTransientError(new MediaRepositoryError("fetch media stats", { code: "57014", message: "statement timeout" })),
    ).toBe(false);
  });

  it("仅有 statement timeout 文案、无 code 57014 时仍可按瞬时错误重试", () => {
    expect(isTransientError(new Error("canceling statement due to statement timeout"))).toBe(true);
  });

  it("识别深层嵌套的 cause 错误", () => {
    const rootError = { message: "Gateway Timeout" };
    const wrappedOnce = new MediaRepositoryError("query", rootError);
    const wrappedTwice = new Error("outer error", { cause: wrappedOnce });
    expect(isTransientError(wrappedTwice)).toBe(true);
  });

  it("对非瞬时错误返回 false", () => {
    expect(isTransientError(null)).toBe(false);
    expect(isTransientError(undefined)).toBe(false);
    expect(isTransientError({ code: "42501", message: "permission denied" })).toBe(false);
    expect(isTransientError({ code: "PGRST205", message: "table missing" })).toBe(false);
    expect(isTransientError(new Error("Record not found"))).toBe(false);
  });
});

describe("isStatementTimeoutError", () => {
  it("仅认 code 57014（含嵌套 cause）", () => {
    expect(isStatementTimeoutError({ code: "57014" })).toBe(true);
    expect(isStatementTimeoutError(new MediaRepositoryError("count", { code: "57014", message: "timeout" }))).toBe(
      true,
    );
    expect(isStatementTimeoutError({ code: "57014", message: "canceling statement due to statement timeout" })).toBe(
      true,
    );
  });

  it("文案含 statement timeout／57014、但无 code 时返回 false", () => {
    expect(isStatementTimeoutError(new Error("canceling statement due to statement timeout"))).toBe(false);
    expect(isStatementTimeoutError({ message: "SQLSTATE 57014" })).toBe(false);
    expect(isStatementTimeoutError("canceling statement due to statement timeout")).toBe(false);
  });

  it("对普通瞬时错误返回 false", () => {
    expect(isStatementTimeoutError({ status: 504, message: "Gateway Timeout" })).toBe(false);
    expect(isStatementTimeoutError({ code: "ETIMEDOUT" })).toBe(false);
  });

  it("message 仅含 157014x 一类数字串时不当作语句超时，仍可按瞬时错误重试", () => {
    expect(isStatementTimeoutError({ message: "ref 157014x" })).toBe(false);
    expect(isTransientError({ message: "gateway timeout ref=157014x" })).toBe(true);
    expect(isTransientError({ code: "ETIMEDOUT", message: "order 157014x stalled" })).toBe(true);
  });
});

describe("shouldRetryMediaCountError", () => {
  it.each([
    [429, "Too Many Requests"],
    [503, "Service Unavailable"],
    [504, "upstream request timeout"],
    [502, "Bad Gateway"],
  ] as const)("httpStatus %s with gateway message does not retry", (httpStatus, message) => {
    const cause = attachDbErrorStatus({ message }, httpStatus);
    const wrapped = new MediaRepositoryError("count media", cause);
    expect(isTransientError(wrapped)).toBe(true);
    expect(shouldRetryMediaCountError(wrapped)).toBe(false);
  });

  it("httpStatus 0（传输失败）仍可按文案瞬时重试", () => {
    const cause = attachDbErrorStatus({ message: "TypeError: fetch failed" }, 0);
    const wrapped = new MediaRepositoryError("count media", cause);
    expect(isTransientError(wrapped)).toBe(true);
    expect(shouldRetryMediaCountError(wrapped)).toBe(true);
  });

  it("无 httpStatus 的瞬时错误仍可重试", () => {
    expect(shouldRetryMediaCountError(new Error("Gateway Timeout"))).toBe(true);
  });
});

describe("withRetry", () => {
  it("无错误时正常返回结果", async () => {
    const fn = vi.fn().mockResolvedValue("success");
    const result = await withRetry(fn);
    expect(result).toBe("success");
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("遇到瞬时错误时重试并在重试后成功", async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(new MediaRepositoryError("fetch", { message: "Gateway Timeout" }))
      .mockResolvedValueOnce("recovered");

    const onRetry = vi.fn();
    const result = await withRetry(fn, { maxRetries: 2, initialDelayMs: 10, onRetry });
    expect(result).toBe("recovered");
    expect(fn).toHaveBeenCalledTimes(2);
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onRetry).toHaveBeenCalledWith(expect.any(MediaRepositoryError), 1, 10);
  });

  it("非瞬时错误立即抛出，不进行重试", async () => {
    const fn = vi.fn().mockRejectedValue(new Error("Invalid parameters"));
    const onRetry = vi.fn();

    await expect(withRetry(fn, { maxRetries: 3, initialDelayMs: 10, onRetry })).rejects.toThrow("Invalid parameters");
    expect(fn).toHaveBeenCalledTimes(1);
    expect(onRetry).not.toHaveBeenCalled();
  });

  it("57014／statement_timeout 立即抛出，不进行重试", async () => {
    const timeoutErr = new MediaRepositoryError("fetch media stats", {
      code: "57014",
      message: "canceling statement due to statement timeout",
    });
    const fn = vi.fn().mockRejectedValue(timeoutErr);
    const onRetry = vi.fn();

    await expect(withRetry(fn, { maxRetries: 3, initialDelayMs: 10, onRetry })).rejects.toBe(timeoutErr);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(onRetry).not.toHaveBeenCalled();
  });

  it("count 路径包装的 57014 同样不重试（与 /api/media 分类计数共用 withRetry）", async () => {
    const timeoutErr = Object.assign(new Error("canceling statement due to statement timeout"), { code: "57014" });
    const fn = vi.fn().mockRejectedValue(timeoutErr);
    const onRetry = vi.fn();

    await expect(withRetry(fn, { maxRetries: 2, initialDelayMs: 10, onRetry })).rejects.toBe(timeoutErr);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(onRetry).not.toHaveBeenCalled();
  });

  it("超过最大重试次数后抛出最后的错误", async () => {
    const timeoutErr = new MediaRepositoryError("fetch", { message: "Gateway Timeout" });
    const fn = vi.fn().mockRejectedValue(timeoutErr);
    const onRetry = vi.fn();

    await expect(withRetry(fn, { maxRetries: 2, initialDelayMs: 10, onRetry })).rejects.toBe(timeoutErr);
    expect(fn).toHaveBeenCalledTimes(3); // 1 initial + 2 retries
    expect(onRetry).toHaveBeenCalledTimes(2);
  });
});
