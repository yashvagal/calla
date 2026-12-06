import { getCalendar } from "@calcom/app-store/_utils/getCalendar";
import { CalendarBusyBlockWriter } from "@calcom/features/busy-blocks/lib/CalendarBusyBlockWriter";
import { BusyBlockRepository } from "@calcom/features/busy-blocks/repositories/BusyBlockRepository";
import { BusyBlockService } from "@calcom/features/busy-blocks/services/BusyBlockService";

export function getBusyBlockService() {
  const repository = new BusyBlockRepository();
  return new BusyBlockService(repository, new CalendarBusyBlockWriter(repository, getCalendar));
}
