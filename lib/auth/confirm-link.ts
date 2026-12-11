import "server-only";

export {
  buildAgentConfirmUrl,
  hasConfirmCredentials,
  readConfirmHash,
  readConfirmQuery,
  safeConfirmNext,
  type ConfirmNext,
  type ConfirmQuery,
  type ConfirmType,
} from "@/lib/auth/confirm-params";

type OriginRequest = {
  headers: { get(name: string): string | null };
  nextUrl: { origin: string; protocol: string };
};

function header(request: OriginRequest, name: string): string | null {
  return request.headers.get(name);
}

/** 协议只接受 http/https，并去掉 URL.protocol 自带的冒号。 */
function httpProtocol(value: string | null | undefined): "http" | "https" | null {
  const protocol = value?.replace(/:$/, "");
  return protocol === "http" || protocol === "https" ? protocol : null;
}

/**
 * 浏览器提交表单时会带上 Origin。只接受与本次请求、Host 或站点规范地址一致的来源，
 * 挡住聊天预览之外的跨站代提交。反向代理的内部 origin 与浏览器看到的公网 origin 不一致时，
 * 仍允许 Host / NEXT_PUBLIC_SITE_URL 对应的来源，避免合法的确认提交被误拒。
 */
export function isSameOrigin(request: OriginRequest): boolean {
  const origin = header(request, "origin");
  if (!origin || origin === "null") return false;
  let actual: URL;
  try {
    actual = new URL(origin);
  } catch {
    return false;
  }
  if (actual.origin === "null") return false;
  // 纵深防御：生产环境额外要求 https 来源（主防线仍是边缘 HTTPS／HSTS 与下方的 allowed 来源比对）。
  if (process.env.VERCEL_ENV === "production" && actual.protocol !== "https:") return false;

  const allowed = new Set<string>([request.nextUrl.origin]);
  const host = header(request, "host")?.split(",")[0]?.trim();
  for (const protocol of [
    httpProtocol(request.nextUrl.protocol),
    httpProtocol(header(request, "x-forwarded-proto")?.split(",")[0]),
  ]) {
    if (host && protocol) allowed.add(`${protocol}://${host}`);
  }
  const site = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (site) {
    try {
      allowed.add(new URL(site).origin);
    } catch {
      // 配置不是绝对地址时不放宽来源。
    }
  }
  return allowed.has(actual.origin);
}
