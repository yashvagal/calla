import { getCustomDomainService } from "@calcom/features/custom-domains/lib/getCustomDomainService";
import { isCronAuthorized } from "@calcom/lib/isCronAuthorized";
import { defaultResponderForAppDir } from "app/api/defaultResponderForAppDir";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

async function postHandler(request: NextRequest) {
  if (!isCronAuthorized(request)) {
    return NextResponse.json({ message: "Not authenticated" }, { status: 401 });
  }
  const service = getCustomDomainService();
  const result = await service.refreshPending();
  return NextResponse.json({ ...result, released: await service.releaseStale() });
}

export const POST = defaultResponderForAppDir(postHandler);
