// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const requireOwner = vi.hoisted(() => vi.fn());
const passkey = vi.hoisted(() => ({
  list: vi.fn(),
  startRegistration: vi.fn(),
  verifyRegistration: vi.fn(),
  startAuthentication: vi.fn(),
  verifyAuthentication: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
}));

vi.mock("@/lib/auth/server", () => ({ requireOwner }));
vi.mock("@/lib/auth/admin-session", () => ({
  generateAdminMagicLink: vi.fn(),
}));
vi.mock("@/lib/auth/confirm-params", () => ({
  buildAgentConfirmUrl: vi.fn(),
}));
vi.mock("@/lib/site", () => ({ SITE_URL: "https://www.bingetrack.ing" }));

import {
  beginPasskeyReauthentication,
  beginPasskeyRegistration,
  deletePasskeyAfterReauth,
  finishPasskeyRegistration,
  listPasskeys,
  renamePasskey,
} from "@/app/(admin)/settings/actions";

const OWNER = { id: "owner-1", email: "owner@example.com" };
const KEY_A = { id: "key-a", friendly_name: "Laptop", created_at: "2026-01-01T00:00:00Z" };
const KEY_B = { id: "key-b", friendly_name: "Phone", created_at: "2026-01-02T00:00:00Z" };

describe("passkey settings server actions", () => {
  beforeEach(() => {
    requireOwner.mockReset();
    for (const method of Object.values(passkey)) method.mockReset();
    requireOwner.mockResolvedValue({ db: { auth: { passkey } }, user: OWNER });
  });

  it("listPasskeys 需要站长身份", async () => {
    passkey.list.mockResolvedValue({ data: [KEY_A], error: null });
    await expect(listPasskeys()).resolves.toEqual({ keys: [KEY_A] });
    expect(requireOwner).toHaveBeenCalledOnce();
  });

  it("renamePasskey 拒绝改他人凭证并校验名称", async () => {
    passkey.list.mockResolvedValue({ data: [KEY_A], error: null });
    await expect(renamePasskey({ passkeyId: "other", friendlyName: "X" })).resolves.toEqual({
      error: "只能修改本人凭证。",
    });
    expect(passkey.update).not.toHaveBeenCalled();

    await expect(renamePasskey({ passkeyId: KEY_A.id, friendlyName: "" })).resolves.toEqual({
      error: "凭证名称应为 1–120 个字符。",
    });
  });

  it("renamePasskey 更新本人凭证后返回新列表", async () => {
    passkey.list
      .mockResolvedValueOnce({ data: [KEY_A, KEY_B], error: null })
      .mockResolvedValueOnce({ data: [{ ...KEY_A, friendly_name: "Desk" }, KEY_B], error: null });
    passkey.update.mockResolvedValue({ data: KEY_A, error: null });

    await expect(renamePasskey({ passkeyId: KEY_A.id, friendlyName: "Desk" })).resolves.toEqual({
      keys: [{ ...KEY_A, friendly_name: "Desk" }, KEY_B],
    });
    expect(passkey.update).toHaveBeenCalledWith({ passkeyId: KEY_A.id, friendlyName: "Desk" });
  });

  it("begin/finishPasskeyRegistration 走服务端 challenge", async () => {
    passkey.startRegistration.mockResolvedValue({
      data: { challenge_id: "c1", options: { challenge: "x" } },
      error: null,
    });
    passkey.verifyRegistration.mockResolvedValue({ data: { id: "key-c" }, error: null });
    passkey.list.mockResolvedValue({ data: [KEY_A, KEY_B], error: null });

    await expect(beginPasskeyRegistration()).resolves.toEqual({
      challengeId: "c1",
      options: { challenge: "x" },
    });
    await expect(finishPasskeyRegistration({ challengeId: "c1", credential: { id: "cred" } })).resolves.toEqual({
      keys: [KEY_A, KEY_B],
    });
    expect(passkey.verifyRegistration).toHaveBeenCalledWith({
      challengeId: "c1",
      credential: { id: "cred" },
    });
  });

  it("deletePasskeyAfterReauth 校验身份、所有权与至少两枚凭证", async () => {
    passkey.verifyAuthentication.mockResolvedValue({
      data: { user: { id: "intruder" }, session: {} },
      error: null,
    });
    await expect(deletePasskeyAfterReauth({ challengeId: "c1", credential: {}, passkeyId: KEY_A.id })).resolves.toEqual(
      { error: "身份验证失败，凭证未更改。" },
    );
    expect(passkey.delete).not.toHaveBeenCalled();

    passkey.verifyAuthentication.mockResolvedValue({
      data: { user: OWNER, session: {} },
      error: null,
    });
    passkey.list.mockResolvedValue({ data: [KEY_A], error: null });
    await expect(deletePasskeyAfterReauth({ challengeId: "c1", credential: {}, passkeyId: KEY_A.id })).resolves.toEqual(
      { error: "请先添加备用凭证，再移除这个凭证。" },
    );

    passkey.list
      .mockResolvedValueOnce({ data: [KEY_A, KEY_B], error: null })
      .mockResolvedValueOnce({ data: [KEY_B], error: null });
    passkey.delete.mockResolvedValue({ data: null, error: null });
    await expect(
      deletePasskeyAfterReauth({ challengeId: "c1", credential: { id: "assert" }, passkeyId: KEY_A.id }),
    ).resolves.toEqual({ keys: [KEY_B] });
    expect(passkey.delete).toHaveBeenCalledWith({ passkeyId: KEY_A.id });
  });

  it("beginPasskeyReauthentication 需要站长身份", async () => {
    passkey.startAuthentication.mockResolvedValue({
      data: { challenge_id: "c2", options: { challenge: "y" } },
      error: null,
    });
    await expect(beginPasskeyReauthentication()).resolves.toEqual({
      challengeId: "c2",
      options: { challenge: "y" },
    });
    expect(requireOwner).toHaveBeenCalled();
  });
});
