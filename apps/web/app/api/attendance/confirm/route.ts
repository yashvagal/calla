import { getAttendanceGuestService } from "@calcom/features/attendance-check/lib/getAttendanceCheckService";
import { WEBAPP_URL } from "@calcom/lib/constants";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

// The "Yes, I'm coming" button posts here. The signed token in the form is the only credential; an
// invalid one changes nothing and the page shows "link isn't valid".
export async function POST(request: NextRequest) {
  const form = await request.formData();
  const uid = String(form.get("uid") ?? "");
  const token = String(form.get("t") ?? "");
  await getAttendanceGuestService().confirm(uid, token);
  const back = new URL(`/attendance/${encodeURIComponent(uid)}`, WEBAPP_URL);
  back.searchParams.set("t", token);
  return NextResponse.redirect(back, 303);
}
