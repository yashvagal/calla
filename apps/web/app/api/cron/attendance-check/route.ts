import { getAttendanceCheckService } from "@calcom/features/attendance-check/lib/getAttendanceCheckService";
import { isCronAuthorized } from "@calcom/lib/isCronAuthorized";
import { defaultResponderForAppDir } from "app/api/defaultResponderForAppDir";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

async function postHandler(request: NextRequest) {
  if (!isCronAuthorized(request)) {
    return NextResponse.json({ message: "Not authenticated" }, { status: 401 });
  }
  const result = await getAttendanceCheckService().runDue();
  return NextResponse.json(result);
}

export const POST = defaultResponderForAppDir(postHandler);
