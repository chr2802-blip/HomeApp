import Anthropic from "@anthropic-ai/sdk";
import { recordAiUsage } from "./ai-usage";

/**
 * What a reader charges a home for a call that failed *after* Anthropic had it.
 *
 * Every reader records a call from `response.usage`, which only exists once `parse`
 * returns. Two failures throw out of `parse` with the bill already run up: the SDK
 * refusing the answer against the zod schema on the way back in (a bare
 * `AnthropicError` — the model answered in full, and was paid for), and a timeout (the
 * request went, and the far end may well have finished it). Recording nothing for those
 * let a home whose answers kept failing spend without `overMonthlyLimit` ever seeing it.
 *
 * Neither leaves a usage behind, so the charge is an estimate, and a high one: the text
 * sent at ~3 characters a token, and the whole `max_tokens` as output. A limit that stops
 * a household a little early is visible on Settings; one that never stops it is not.
 * An `APIError` with a status (no key, no credit, overloaded) was refused before any work
 * and is not charged. The row carries no duration, so the System page's call times stay
 * a measure of answers that came back.
 */
export function billedFailure(error: unknown): boolean {
  if (error instanceof Anthropic.APIError) {
    const Timeout = Anthropic.APIConnectionTimeoutError;
    return typeof Timeout === "function" && error instanceof Timeout;
  }
  return error instanceof Anthropic.AnthropicError;
}

/** A deliberately high token count for text sent to the model. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 3);
}

export async function recordFailedAiCall(
  error: unknown,
  homeId: string,
  feature: string,
  model: string,
  sent: { system: string; content: string; maxTokens: number },
): Promise<void> {
  if (!billedFailure(error)) return;
  await recordAiUsage(
    homeId,
    feature,
    model,
    estimateTokens(sent.system + sent.content),
    sent.maxTokens,
    null,
  );
}
