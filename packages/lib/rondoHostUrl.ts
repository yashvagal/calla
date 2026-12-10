import { isRondoRoomUrl } from "./CalEventParser";

// The organizer's own way into a Calla Video room on Rondo: /h/<code> signs them in as host, while
// guests use /r/<code> and wait in the lobby. Only for links that are Rondo rooms; null otherwise.
export function getRondoHostUrl(url?: string | null): string | null {
  if (!isRondoRoomUrl(url)) return null;
  return url.replace(/\/r\/(c-[a-z2-7]{12})$/, "/h/$1");
}
