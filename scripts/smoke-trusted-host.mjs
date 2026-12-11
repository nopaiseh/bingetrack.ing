/**
 * 部署冒烟只对正式域名与本团队 Vercel 预览域名附带保护绕过密钥。
 * Vercel 主机必须整段匹配 `[a-z0-9-]+-nopaiseh-team.vercel.app`，避免任意 *.vercel.app。
 */
export const TRUSTED_HOST = /^(?:(?:www\.)?bingetrack\.ing|[a-z0-9-]+-nopaiseh-team\.vercel\.app)$/;

/** 判断冒烟目标主机是否允许附带 Vercel 保护绕过头。 */
export function isTrustedSmokeHost(hostname) {
  return TRUSTED_HOST.test(hostname);
}
