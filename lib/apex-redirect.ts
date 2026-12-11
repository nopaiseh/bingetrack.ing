import { NextResponse, type NextRequest } from "next/server";
import { HSTS_HEADER_VALUE } from "@/lib/csp";

export const APEX_HOSTNAME = "bingetrack.ing";
export const WWW_ORIGIN = "https://www.bingetrack.ing";

/**
 * Normalize a Host header for comparison: trim, lowercase, strip port.
 * IPv6 literals keep the bracketed form (`[::1]`).
 */
export function hostnameFromHostHeader(hostHeader: string | null | undefined): string {
  if (!hostHeader) return "";
  const trimmed = hostHeader.trim().toLowerCase();
  if (!trimmed) return "";
  if (trimmed.startsWith("[")) {
    const end = trimmed.indexOf("]");
    return end === -1 ? trimmed : trimmed.slice(0, end + 1);
  }
  const colon = trimmed.indexOf(":");
  return colon === -1 ? trimmed : trimmed.slice(0, colon);
}

/** True only for the bare apex `bingetrack.ing` (not www, preview, or localhost). */
export function isApexHostname(hostname: string): boolean {
  return hostname === APEX_HOSTNAME;
}

/** Prefer Host header (strip port); fall back to nextUrl when Host is absent (e.g. unit tests). */
export function requestHostname(request: NextRequest): string {
  const fromHeader = hostnameFromHostHeader(request.headers.get("host"));
  if (fromHeader) return fromHeader;
  return request.nextUrl.hostname.toLowerCase();
}

/**
 * 308 to `https://www.bingetrack.ing` with the same path/query and full HSTS.
 * Returns null when the request is not for the apex host.
 */
export function redirectApexToWww(request: NextRequest): NextResponse | null {
  if (!isApexHostname(requestHostname(request))) return null;

  const destination = new URL(`${request.nextUrl.pathname}${request.nextUrl.search}`, WWW_ORIGIN);
  const response = NextResponse.redirect(destination, 308);
  response.headers.set("Strict-Transport-Security", HSTS_HEADER_VALUE);
  return response;
}
