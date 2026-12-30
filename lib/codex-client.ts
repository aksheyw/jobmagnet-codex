import { Codex } from "@openai/codex-sdk";

/**
 * The model every Codex agent runs on. It is named here on purpose.
 *
 * With no model set, the Codex CLI picks its own default, and that default is
 * tied to the CLI version. That is how production broke on 2026-10-14: CLI
 * 0.133 defaulted to gpt-5.5, and OpenAI retired gpt-5.5 for ChatGPT sign-ins
 * ("model_not_found"). Every generation failed until the model was pinned.
 *
 * Default: gpt-6.1-terra. OpenAI describes it as "a fast, efficient model for
 * clear writing, visual understanding, and computer use" (models page, read
 * 2026-12-30). It needs Codex CLI 0.159.0 or later. Override with CODEX_MODEL
 * in the container env to change it without a code change.
 */
export const CODEX_MODEL = process.env.CODEX_MODEL?.trim() || "gpt-6.1-terra";

export function createCodexClient(): Codex {
  return new Codex();
}

export type { Codex };
