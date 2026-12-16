import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { checkRateLimit, recordFailedAttempt } from "@/lib/rate-limit";
import { MAX_PHOTO_BYTES, readPhotoMeta } from "@/lib/photo-file";
import { readYarnLabel, type YarnLabel } from "@/lib/yarn-label";

export const dynamic = "force-dynamic";
/** The reader gives up at `LABEL_TIMEOUT_MS` (40 s), inside this. */
export const maxDuration = 60;

export type YarnLabelResponse =
  | { ok: true; label: YarnLabel }
  | { ok: false; reason: "unavailable" | "over-limit" | "not-label" | "too-many" | "not-image"; minutes?: number };

/**
 * A photograph of a yarn's band, read into the fields of the form it was taken from
 * (`readYarnLabel`). The picture is shrunk in the browser first, and measured again here
 * from its own bytes, as every picture is; it is never stored — only the words read off it
 * travel back, into a form the knitter still checks and saves.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user?.homeId) return new NextResponse(null, { status: 401 });

  const bytes = new Uint8Array(await request.arrayBuffer());
  const meta = bytes.byteLength <= MAX_PHOTO_BYTES ? readPhotoMeta(bytes) : null;
  if (!meta) return NextResponse.json<YarnLabelResponse>({ ok: false, reason: "not-image" });

  const limit = await checkRateLimit("yarn-label", user.id);
  if (!limit.allowed) {
    return NextResponse.json<YarnLabelResponse>({ ok: false, reason: "too-many", minutes: limit.retryAfterMinutes });
  }
  await recordFailedAttempt("yarn-label", user.id);

  const outcome = await readYarnLabel(bytes, meta.contentType, user.homeId);
  return NextResponse.json<YarnLabelResponse>(outcome.ok ? { ok: true, label: outcome.label } : { ok: false, reason: outcome.reason });
}
