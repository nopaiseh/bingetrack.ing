import { expect, test } from "vitest";
import { withAuthSessionCookieFlags } from "@/lib/auth/session-cookie-flags";

test("setAll 强制 HttpOnly、Secure、SameSite=Lax，覆盖传入选项", () => {
  expect(
    withAuthSessionCookieFlags({
      path: "/",
      httpOnly: false,
      secure: false,
      sameSite: "strict",
      maxAge: 60,
    }),
  ).toEqual({
    path: "/",
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    maxAge: 60,
  });
});

test("未传 options 时仍强制安全标志", () => {
  expect(withAuthSessionCookieFlags(undefined)).toEqual({
    httpOnly: true,
    secure: true,
    sameSite: "lax",
  });
});
