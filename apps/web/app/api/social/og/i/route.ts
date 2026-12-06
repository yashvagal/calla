import { NextRequest } from "next/server";

import { GET as renderOgImage } from "../image/route";

export const runtime = "nodejs";

const OG_IMAGE_PATH = "/api/social/og/image?";

// Page metadata points crawlers here with the og image path URL-encoded in ?url=. Only our own image
// route is rendered, so this can't be used to fetch arbitrary URLs.
export async function GET(req: NextRequest): Promise<Response> {
  const path = req.nextUrl.searchParams.get("url");
  if (!path || !path.startsWith(OG_IMAGE_PATH)) {
    return new Response("Bad request", { status: 400 });
  }
  const target = new URL(path, req.nextUrl.origin);
  if (target.pathname !== "/api/social/og/image") {
    return new Response("Bad request", { status: 400 });
  }
  return renderOgImage(new NextRequest(target, { headers: req.headers }));
}
