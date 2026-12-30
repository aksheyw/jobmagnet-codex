/**
 * Regression test for signed download links and the fresh-link endpoint.
 * Run: `npx tsx scripts/regression-download-link.ts`
 *
 * BUG this pins (found 2026-12-30): a download link was signed once, at
 * generation time, and stored in the database. It expired after 7 days, so the
 * Download button on every older portfolio returned 403. The app now asks
 * POST /sign-download for a fresh short-lived link on each click.
 */
process.env.HMAC_SIGNING_KEY = "test-only-signing-key";
process.env.PUBLIC_VPS_BASE_URL = "https://engine.example.test";

import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const jobsDir = mkdtempSync(join(tmpdir(), "jm-jobs-"));
process.env.JOBMAGNET_JOBS_DIR = jobsDir;
mkdirSync(join(jobsDir, "job-with-zip"));
writeFileSync(join(jobsDir, "job-with-zip", "job-with-zip.zip"), "zip-bytes");

const { signDownloadUrl, verifyDownloadToken } = await import("../lib/download-link.js");
const { signDownloadHandler, FRESH_LINK_TTL_SECONDS } = await import("../routes/sign-download.js");

let passed = 0;
let failed = 0;
function check(name: string, ok: boolean) {
  if (ok) passed++;
  else failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
}

function parts(url: string) {
  const u = new URL(url);
  return {
    jobId: decodeURIComponent(u.pathname.split("/").pop() ?? ""),
    exp: u.searchParams.get("exp") ?? "",
    sig: u.searchParams.get("sig") ?? "",
    origin: u.origin,
  };
}

// ── signDownloadUrl / verifyDownloadToken ──
{
  const p = parts(signDownloadUrl("https://engine.example.test/", "job-1", 600));
  const now = Math.floor(Date.now() / 1000);
  check("a fresh link verifies", verifyDownloadToken(p.jobId, p.exp, p.sig));
  check("the custom lifetime is honoured (about 600 s)", Math.abs(Number(p.exp) - now - 600) <= 2);
  check("a link for one job does not verify for another", !verifyDownloadToken("job-2", p.exp, p.sig));
  check("a changed expiry does not verify", !verifyDownloadToken(p.jobId, String(Number(p.exp) + 60), p.sig));
  check("a trailing slash on the base URL is dropped", p.origin === "https://engine.example.test");
}
{
  const p = parts(signDownloadUrl("https://engine.example.test", "job-1", -5));
  check("an expired link does not verify", !verifyDownloadToken(p.jobId, p.exp, p.sig));
}

// ── POST /sign-download handler ──
interface Sent { status: number; body: { ok: boolean; url?: string; expires_in?: number; error?: string } }
async function call(body: unknown): Promise<Sent> {
  const sent: Sent = { status: 200, body: { ok: false } };
  const reply = {
    code(status: number) { sent.status = status; return reply; },
    send(payload: Sent["body"]) { sent.body = payload; return reply; },
  };
  const req = { body, log: { warn() {} } };
  await signDownloadHandler(req as never, reply as never);
  return sent;
}
{
  const r = await call({ job_id: "job-with-zip" });
  const p = r.body.url ? parts(r.body.url) : null;
  check("a job with a zip gets 200 and a link", r.status === 200 && r.body.ok === true && p !== null);
  check("that link verifies for the same job", p !== null && p.jobId === "job-with-zip" && verifyDownloadToken(p.jobId, p.exp, p.sig));
  check("that link is short-lived", r.body.expires_in === FRESH_LINK_TTL_SECONDS && FRESH_LINK_TTL_SECONDS <= 3600);
}
{
  const r = await call({ job_id: "job-without-zip" });
  check("a job with no zip gets 404 and no link", r.status === 404 && r.body.url === undefined);
}
{
  const r = await call({ job_id: "../../etc/passwd" });
  check("a path-like job id is rejected with 400", r.status === 400 && r.body.url === undefined);
}
{
  const r = await call({});
  check("a missing job id is rejected with 400", r.status === 400);
}

// ── clientIp: the rate-limit key for public routes ──
{
  const { clientIp } = await import("../lib/client-ip.js");
  check("uses the Cloudflare visitor address when present", clientIp({ "cf-connecting-ip": "203.0.113.7" }, "172.23.0.1") === "203.0.113.7");
  check("two visitors get two different keys", clientIp({ "cf-connecting-ip": "203.0.113.7" }, "172.23.0.1") !== clientIp({ "cf-connecting-ip": "198.51.100.9" }, "172.23.0.1"));
  check("falls back to the socket address when the header is missing", clientIp({}, "172.23.0.1") === "172.23.0.1");
  check("falls back when the header is blank", clientIp({ "cf-connecting-ip": "  " }, "172.23.0.1") === "172.23.0.1");
  check("takes the first value of a repeated header", clientIp({ "cf-connecting-ip": ["203.0.113.7", "x"] }, "172.23.0.1") === "203.0.113.7");
}

console.log(`\n${passed}/${passed + failed} passed`);
if (failed > 0) process.exit(1);
