import { getCalendar } from "@calcom/app-store/_utils/getCalendar";
import { WEBAPP_URL } from "@calcom/lib/constants";
import { MinuetFeedRepository } from "../repositories/MinuetFeedRepository";
import { MinuetFeedService } from "../services/MinuetFeedService";
import { GoogleCalendarEventSource } from "./GoogleCalendarEventSource";

export function getMinuetFeedRepository() {
  return new MinuetFeedRepository();
}

export function getMinuetFeedService() {
  const repository = getMinuetFeedRepository();
  return new MinuetFeedService(
    repository,
    new GoogleCalendarEventSource(repository, getCalendar),
    WEBAPP_URL
  );
}
