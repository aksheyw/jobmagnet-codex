import type { FastifyReply, FastifyRequest } from "fastify";
import { stat } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { signDownloadUrl } from "../lib/download-link.js";

const JOBS_ROOT = process.env.JOBMAGNET_JOBS_DIR ?? "/var/jobmagnet/jobs";
const VPS_BASE_URL = process.env.PUBLIC_VPS_BASE_URL ?? "";

/** A fresh link is made per click, so it only needs to outlive the redirect. */
export const FRESH_LINK_TTL_SECONDS = 10 * 60;

const BodySchema = z.object({
  job_id: z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/, "invalid job id"),
});

/**
 * POST /sign-download { job_id } — bearer-protected (see the onRequest hook).
 *
 * Returns a fresh, short-lived signed link for a job's zip. The link stored in
 * the database at generation time expires after 7 days, so the app calls this
 * on each Download click instead of using the stored one. The app decides who
 * may download; this route only signs for a caller that holds the shared secret.
 */
export async function signDownloadHandler(req: FastifyRequest, reply: FastifyReply) {
  const body = BodySchema.safeParse(req.body);
  if (!body.success) {
    return reply.code(400).send({ ok: false, error: "invalid job id" });
  }
  if (!VPS_BASE_URL) {
    req.log.warn("sign-download: PUBLIC_VPS_BASE_URL is not set");
    return reply.code(500).send({ ok: false, error: "download links are not configured" });
  }

  const { job_id: jobId } = body.data;
  try {
    const st = await stat(join(JOBS_ROOT, jobId, `${jobId}.zip`));
    if (!st.isFile()) {
      return reply.code(404).send({ ok: false, error: "portfolio not found" });
    }
  } catch (err) {
    req.log.warn({ err, jobId }, "sign-download: zip not found");
    return reply.code(404).send({ ok: false, error: "portfolio not found" });
  }

  return reply.send({
    ok: true,
    url: signDownloadUrl(VPS_BASE_URL, jobId, FRESH_LINK_TTL_SECONDS),
    expires_in: FRESH_LINK_TTL_SECONDS,
  });
}
