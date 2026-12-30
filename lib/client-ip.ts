type HeaderValue = string | string[] | undefined;

/**
 * The real visitor IP for a request that arrived through the Cloudflare Tunnel.
 *
 * Every request reaches this server from the tunnel's local address, so the
 * socket IP is the same for all visitors and a per-IP rate limit on it is in
 * fact one shared bucket. Cloudflare sets `cf-connecting-ip` to the visitor's
 * address and overwrites any value the visitor sends. The server is reachable
 * only through the tunnel, so the header can be trusted here. If it is missing
 * (a direct local call), fall back to the socket IP.
 */
export function clientIp(headers: Record<string, HeaderValue>, socketIp: string): string {
  const raw = headers["cf-connecting-ip"];
  const value = (Array.isArray(raw) ? raw[0] : raw)?.trim();
  return value ? value : socketIp;
}
