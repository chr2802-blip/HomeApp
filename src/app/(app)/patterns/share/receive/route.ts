import { NextResponse } from "next/server";

/**
 * Where the phone's share menu posts a PDF (`share_target` in the manifest). The service
 * worker answers that POST itself (`receiveSharedPattern` in `public/sw.js`) — a pattern
 * is often more than the 4.5 MB a request to Vercel may carry — so arriving here means
 * no worker was running this page yet. The file is not read: the share page says so and
 * offers the file picker instead.
 */
export function POST(request: Request) {
  return NextResponse.redirect(new URL("/patterns/share?missed=1", request.url), 303);
}
