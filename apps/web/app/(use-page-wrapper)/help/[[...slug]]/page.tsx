import Link from "next/link";
import { notFound } from "next/navigation";

import { APP_NAME } from "@calcom/lib/constants";

// In-app help for this instance. The settings screens used to link to the upstream project's
// help site; these short articles describe how each setting behaves here instead.

type Article = { title: string; body: string[] };

const ARTICLES: Record<string, Article> = {
  "event-types/booking-questions": {
    title: "Booking questions",
    body: [
      "Booking questions are the fields people fill in when they book: name and email are always asked, and you can add your own, such as phone number, company or a short text answer.",
      "Each question can be required or optional, and hidden questions can still be filled in through the booking link. Answers appear in the booking details and in the confirmation email.",
    ],
  },
  "event-types/how-to-requires": {
    title: "Requires confirmation",
    body: [
      "With this on, a new booking waits for you to accept it. The person sees that their request is pending, and nothing is added to your calendar until you confirm.",
      "Accept or decline from Bookings > Unconfirmed. You can also require confirmation only when someone books with short notice. Seats can't be combined with this setting.",
    ],
  },
  "event-types/disable-canceling-rescheduling": {
    title: "Disable cancelling and rescheduling",
    body: [
      "These switches remove the cancel or reschedule links from confirmation emails and the booking page, so people have to contact you to change a meeting.",
      "You can still cancel or reschedule any booking yourself from Bookings.",
    ],
  },
  "event-types/hide-notes": {
    title: "Hide notes in calendar",
    body: [
      "Answers to booking questions and notes are left out of the calendar event, which is useful when your calendar is shared with others. They still appear in your email and in the booking details here.",
    ],
  },
  "event-types/private-links": {
    title: "Private links",
    body: [
      "A private link books this event type without showing your username or your public page. Each link can expire on a date or after a set number of bookings.",
      "Use them for one-off meetings you don't want listed publicly. Delete a link to stop it working.",
    ],
  },
  "event-types/offer-seats": {
    title: "Offer seats",
    body: [
      "Seats let several people book the same time slot, up to the number you set, like a class or a group call. Each person gets their own booking and confirmation.",
      "Turning seats on switches off guests and requires-confirmation for this event type. You can choose whether attendees see each other's names.",
    ],
  },
  "event-types/hideorganizersemail": {
    title: "Hide organizer's email",
    body: [
      "Your email address is left off the booking page, the emails people receive and the calendar invite. Replies go to the address you set as the reply-to, if any.",
    ],
  },
  "event-types/timezone-lock": {
    title: "Lock timezone on booking page",
    body: [
      "The booking page shows times in the timezone you pick instead of the visitor's own. Use it for in-person meetings, where the meeting's local time is what matters.",
    ],
  },
  "event-types/allow-rescheduling": {
    title: "Allow rescheduling past events",
    body: [
      "Normally a meeting that has already happened can't be rescheduled from its link. With this on, the reschedule link keeps working after the meeting time, so people can book a follow-up in the same thread.",
    ],
  },
  "event-types/optimized-slots": {
    title: "Optimized slots",
    body: [
      "Time slots are arranged around your existing meetings so they fit the gaps, instead of always starting on the hour. This leaves fewer awkward gaps in your day.",
    ],
  },
  "event-types/booking-frequency": {
    title: "Limit booking frequency",
    body: [
      "Caps how many times this event type can be booked per day, week, month or year. Once the cap is reached, the remaining slots in that period disappear from the booking page.",
    ],
  },
  "event-types/limit-future-bookings": {
    title: "Limit future bookings",
    body: [
      "Stops people from booking too far ahead, for example no more than 30 days out, or only within a fixed date range.",
    ],
  },
  "event-types/booker-active-booking-limit": {
    title: "Limit upcoming bookings per person",
    body: [
      "Sets how many upcoming bookings one email address can hold at once for this event type. People can book again after an earlier meeting has passed. Recurring events can't use this limit.",
    ],
  },
  "event-types/recurring-events": {
    title: "Recurring events",
    body: [
      "People book a series in one go, for example weekly for 6 weeks. Each occurrence becomes its own booking, and each can be cancelled separately.",
    ],
  },
  "routing/headless-routing": {
    title: "Embedding on your site",
    body: [
      "Embed puts a booking page on another website: inline in the page, as a pop-up from a button, or as a floating button. Copy the code from Embed and paste it into your site's HTML.",
    ],
  },
  "security/blocklist": {
    title: "Blocklist",
    body: [
      "Add an email address or a whole domain to stop it from booking with you. Blocked people see a generic message and no booking is created.",
    ],
  },
  "calendar/google-invites": {
    title: "Not seeing the invite in Google Calendar?",
    body: [
      "Google Calendar can hide invitations from senders you haven't emailed before. Your booking is confirmed either way, and the confirmation email has the details.",
      "To see the invite, open Google Calendar settings > Event settings > Add invitations to my calendar, and choose From everyone, or accept the invite from the confirmation email.",
    ],
  },
  webhooks: {
    title: "Webhooks",
    body: [
      "A webhook sends booking events (created, rescheduled, cancelled and more) to a URL you control, so other tools can react to them.",
      "Each request is signed with your secret so you can check it came from here. Pick the events you need when you create the webhook.",
    ],
  },
};

const TOPICS = Object.entries(ARTICLES);

export const generateMetadata = async () => ({ title: `Help | ${APP_NAME}` });

const Page = async ({ params }: { params: Promise<{ slug?: string[] }> }) => {
  const { slug } = await params;
  const key = slug?.join("/");
  const article = key ? ARTICLES[key] : undefined;
  if (key && !article) notFound();

  return (
    <main className="bg-subtle dark:bg-default min-h-screen px-4 py-12">
      <div className="mx-auto w-full max-w-2xl">
        <Link href="/help" className="text-subtle hover:text-emphasis text-sm">
          {APP_NAME} help
        </Link>
        {article ? (
          <article className="bg-default dark:bg-cal-muted border-subtle mt-4 rounded-xl border p-6 sm:p-10">
            <h1 className="font-cal text-emphasis text-2xl">{article.title}</h1>
            {article.body.map((p) => (
              <p key={p} className="text-default mt-4 text-base leading-relaxed">
                {p}
              </p>
            ))}
            <Link href="/event-types" className="text-emphasis mt-8 inline-block text-sm font-medium underline underline-offset-4">
              Back to event types
            </Link>
          </article>
        ) : (
          <section className="bg-default dark:bg-cal-muted border-subtle mt-4 rounded-xl border p-6 sm:p-10">
            <h1 className="font-cal text-emphasis text-2xl">Help</h1>
            <ul className="divide-subtle mt-6 divide-y">
              {TOPICS.map(([k, a]) => (
                <li key={k}>
                  <Link href={`/help/${k}`} className="text-default hover:text-emphasis block py-3 text-base">
                    {a.title}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
};

export default Page;
