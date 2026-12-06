import { isCronAuthorized } from "@calcom/lib/isCronAuthorized";
import { getBusyBlockService } from "@calcom/features/busy-blocks/lib/getBusyBlockService";
import { defaultResponderForAppDir } from "app/api/defaultResponderForAppDir";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

async function postHandler(request: NextRequest) {
  if (!isCronAuthorized(request)) {
    return NextResponse.json({ message: "Not authenticated" }, { status: 401 });
  }
  const result = await getBusyBlockService().runDue();
  return NextResponse.json(result);
}

export const POST = defaultResponderForAppDir(postHandler);
