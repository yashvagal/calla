"use client";

import { getBookerWrapperClasses } from "@calcom/features/bookings/Booker/utils/getBookerWrapperClasses";
import { BookerWebWrapper as Booker } from "@calcom/web/modules/bookings/components/BookerWebWrapper";
import BookingPageErrorBoundary from "@components/error/BookingPageErrorBoundary";
import type { inferSSRProps } from "@lib/types/inferSSRProps";
import type { getServerSideProps } from "@server/lib/team/[slug]/[type]/getServerSideProps";
import type { EmbedProps } from "app/WithEmbedSSR";
import { useSearchParams } from "next/navigation";
import { BookingPausedNotice } from "~/plans/BookingPausedNotice";
import { getMultipleDurationValue } from "~/users/views/users-type-public-view";

export type PageProps = inferSSRProps<typeof getServerSideProps> & EmbedProps;

export default function TeamTypePage({ slug, user, isEmbed, booking, eventData, isPaused }: PageProps) {
  const searchParams = useSearchParams();

  if (isPaused) return <BookingPausedNotice name={eventData.team?.name ?? eventData.profile?.name} />;

  return (
    <BookingPageErrorBoundary>
      <main className={getBookerWrapperClasses({ isEmbed: !!isEmbed })}>
        <Booker
          username={user}
          eventSlug={slug}
          isTeamEvent
          bookingData={booking}
          eventData={eventData}
          entity={{ ...eventData.entity, eventTypeId: eventData?.id }}
          durationConfig={eventData.metadata?.multipleDuration}
          duration={getMultipleDurationValue(
            eventData.metadata?.multipleDuration,
            searchParams?.get("duration"),
            eventData.length
          )}
        />
      </main>
    </BookingPageErrorBoundary>
  );
}
