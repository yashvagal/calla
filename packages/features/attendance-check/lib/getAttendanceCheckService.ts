import AttendanceAlertEmail from "@calcom/emails/templates/attendance-alert-email";
import AttendanceAskEmail from "@calcom/emails/templates/attendance-ask-email";
import { attendanceToken } from "@calcom/features/attendance-check/lib/attendanceToken";
import { AttendanceCheckRepository } from "@calcom/features/attendance-check/repositories/AttendanceCheckRepository";
import { AttendanceCheckService } from "@calcom/features/attendance-check/services/AttendanceCheckService";
import { AttendanceGuestService } from "@calcom/features/attendance-check/services/AttendanceGuestService";
import { WEBAPP_URL } from "@calcom/lib/constants";

export function attendanceConfirmUrl(bookingUid: string) {
  return `${WEBAPP_URL}/attendance/${bookingUid}?t=${attendanceToken(bookingUid)}`;
}

export function getAttendanceCheckService() {
  return new AttendanceCheckService(new AttendanceCheckRepository(), {
    ask: async (email) => {
      await new AttendanceAskEmail({
        ...email,
        confirmUrl: attendanceConfirmUrl(email.bookingUid),
      }).sendEmail();
    },
    alert: async (email) => {
      await new AttendanceAlertEmail(email).sendEmail();
    },
  });
}

export function getAttendanceGuestService() {
  return new AttendanceGuestService(new AttendanceCheckRepository());
}
