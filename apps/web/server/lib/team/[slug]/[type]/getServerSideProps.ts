import { getServerSession } from "@calcom/features/auth/lib/getServerSession";
import { EventRepository } from "@calcom/features/eventtypes/repositories/EventRepository";
import { getPlanService } from "@calcom/features/plans/lib/getPlanService";
import slugify from "@calcom/lib/slugify";
import {
  processReschedule,
  processSeatedEvent,
  type TypePageProps,
} from "@server/lib/[user]/[type]/getServerSideProps";
import type { GetServerSidePropsContext } from "next";
import { z } from "zod";

const paramsSchema = z.object({
  slug: z.string().transform((s) => slugify(s)),
  type: z.string().transform((s) => slugify(s)),
});

// Team booking pages reuse the user booker; the public event loader already resolves a
// team by slug when isTeamEvent is set, and the slots engine handles round robin and collective.
export const getServerSideProps = async (context: GetServerSidePropsContext) => {
  const parsed = paramsSchema.safeParse(context.params);
  if (!parsed.success) return { notFound: true } as const;
  const { slug: teamSlug, type: slug } = parsed.data;

  const session = await getServerSession({ req: context.req });
  const { rescheduleUid, bookingUid } = context.query;
  const allowRescheduleForCancelledBooking = context.query.allowRescheduleForCancelledBooking === "true";

  const eventData = await EventRepository.getPublicEvent(
    { username: teamSlug, eventSlug: slug, isTeamEvent: true, org: null, fromRedirectOfNonOrgLink: false },
    session?.user?.id
  );
  if (!eventData) return { notFound: true } as const;

  const props: TypePageProps = {
    eventData,
    user: teamSlug,
    slug,
    isBrandingHidden: false,
    isSEOIndexable: true,
    themeBasis: null,
    bookingUid: bookingUid ? `${bookingUid}` : null,
    rescheduleUid: null,
    orgBannerUrl: null,
  };
  props.isPaused = !(await getPlanService().canEventAcceptBookings({
    teamId: eventData.teamId ?? null,
    ownerId: null,
  }));

  if (rescheduleUid) {
    const result = await processReschedule({
      props,
      rescheduleUid,
      session,
      allowRescheduleForCancelledBooking,
    });
    if (result) return result;
  } else if (bookingUid) {
    const result = await processSeatedEvent({ props, bookingUid, allowRescheduleForCancelledBooking });
    if (result) return result;
  }

  return { props };
};
