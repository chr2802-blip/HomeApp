import type { HomeLanguage } from "@prisma/client";
import { finishKnitPattern, startKnitPattern } from "@/app/actions/knit-patterns";
import { sayIn } from "@/lib/copy/say";
import { KNIT_PATTERN } from "@/lib/copy/knitting";
import { MAX_PATTERN_BYTES, PART_BYTES, formatBytes, startsLikePdf, type PatternYarn } from "@/lib/knit-pattern";

/**
 * Sends a PDF to be kept as a pattern, in the browser: opened by `startKnitPattern`, sent
 * part by part, closed by `finishKnitPattern`. A part that fails is sent again twice
 * before the whole upload gives up — a phone on the sofa loses a request now and then.
 */
export async function uploadPattern(
  file: Blob & { name?: string },
  options: {
    name: string;
    yarns?: PatternYarn[];
    projectId?: string | null;
    language: HomeLanguage;
    onProgress?: (share: number) => void;
  },
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const say = sayIn(options.language);

  if (file.size > MAX_PATTERN_BYTES) {
    return { ok: false, error: say(KNIT_PATTERN.tooBig, { max: formatBytes(MAX_PATTERN_BYTES, options.language) }) };
  }
  // The name and type a phone gives a file are not evidence; its first bytes are.
  const head = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
  if (!startsLikePdf(head)) return { ok: false, error: say(KNIT_PATTERN.notPdf) };

  const started = await startKnitPattern({
    name: options.name,
    fileName: file.name ?? "",
    size: file.size,
    yarns: options.yarns ?? [],
  }).catch(() => null);
  if (!started) return { ok: false, error: say(KNIT_PATTERN.failed) };
  if (!started.ok) return started;

  options.onProgress?.(0);
  for (let index = 0; index < started.partCount; index++) {
    const body = file.slice(index * PART_BYTES, (index + 1) * PART_BYTES);
    if (!(await sendPart(started.id, index, body))) return { ok: false, error: say(KNIT_PATTERN.failed) };
    options.onProgress?.((index + 1) / started.partCount);
  }

  const finished = await finishKnitPattern(started.id, options.projectId ?? null).catch(() => null);
  if (!finished?.ok) return { ok: false, error: finished && !finished.ok ? finished.error : say(KNIT_PATTERN.failed) };
  return { ok: true, id: started.id };
}

async function sendPart(id: string, index: number, body: Blob) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(`/api/knit-patterns/${id}/${index}`, {
        method: "POST",
        headers: { "content-type": "application/octet-stream" },
        body,
      });
      if (response.ok) return true;
      // Refused for what was sent, not for the network: sending it again changes nothing.
      if (response.status < 500) return false;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 800 * (attempt + 1)));
  }
  return false;
}

/** Reads a kept pattern back into one buffer, its parts fetched side by side. */
export async function downloadPattern(id: string, partCount: number): Promise<Uint8Array> {
  const parts = await Promise.all(
    Array.from({ length: partCount }, async (_, index) => {
      const response = await fetch(`/api/knit-patterns/${id}/${index}`);
      if (!response.ok) throw new Error(`part ${index}: ${response.status}`);
      return new Uint8Array(await response.arrayBuffer());
    }),
  );
  const whole = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    whole.set(part, at);
    at += part.length;
  }
  return whole;
}
