// @vitest-environment node
import { describe, expect, it } from "vitest";
import { isTrustedSmokeHost, TRUSTED_HOST } from "../scripts/smoke-trusted-host.mjs";

describe("smoke trusted host", () => {
  it("允许正式域名与本团队 Vercel 预览主机", () => {
    expect(isTrustedSmokeHost("bingetrack.ing")).toBe(true);
    expect(isTrustedSmokeHost("www.bingetrack.ing")).toBe(true);
    expect(isTrustedSmokeHost("bingetracking-git-main-nopaiseh-team.vercel.app")).toBe(true);
    expect(isTrustedSmokeHost("project-abc123-nopaiseh-team.vercel.app")).toBe(true);
  });

  it("拒绝任意 vercel.app 与其他主机", () => {
    expect(isTrustedSmokeHost("evil.vercel.app")).toBe(false);
    expect(isTrustedSmokeHost("bingetracking-git-main-other-team.vercel.app")).toBe(false);
    expect(isTrustedSmokeHost("nopaiseh-team.vercel.app")).toBe(false);
    expect(isTrustedSmokeHost("Evil-nopaiseh-team.vercel.app")).toBe(false);
    expect(isTrustedSmokeHost("under_score-nopaiseh-team.vercel.app")).toBe(false);
    expect(isTrustedSmokeHost("attacker.com")).toBe(false);
    expect(isTrustedSmokeHost("bingetrack.ing.evil.com")).toBe(false);
    expect(isTrustedSmokeHost("www.bingetrack.ing.evil.com")).toBe(false);
  });

  it("整段锚定：不能只靠后缀部分匹配，且 Vercel 段仅 [a-z0-9-]+", () => {
    expect(TRUSTED_HOST.source).toContain("[a-z0-9-]+-nopaiseh-team\\.vercel\\.app)$");
    expect(TRUSTED_HOST.source.startsWith("^(?:")).toBe(true);
    expect(TRUSTED_HOST.test("prefixbingetrack.ing")).toBe(false);
    expect(TRUSTED_HOST.test("x-nopaiseh-team.vercel.app.evil")).toBe(false);
  });
});
