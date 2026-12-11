/**
 * 部署冒烟只对正式域名与本团队 Vercel 预览域名附带保护绕过密钥。
 * Vercel 主机必须整段匹配并以 -nopaiseh-team.vercel.app 结尾，避免任意 *.vercel.app。
 */
export const TRUSTED_HOST = /^(?:(?:www\.)?bingetrack\.ing|.+-nopaiseh-team\.vercel\.app)$/;

/** 判断冒烟目标主机是否允许附带 Vercel 保护绕过头。 */
export function isTrustedSmokeHost(hostname) {
  return TRUSTED_HOST.test(hostname);
}
