"use client";

import type { TeamService } from "@calcom/features/teams/services/TeamService";
import { Avatar } from "@calcom/ui/components/avatar";
import { Icon } from "@calcom/ui/components/icon";
import Link from "next/link";

type PublicTeam = NonNullable<Awaited<ReturnType<TeamService["getPublicPage"]>>>;

type Props = {
  team: PublicTeam;
  labels: {
    minutes: string;
    roundRobin: string;
    collective: string;
    bookMember: string;
    nothingToBook: string;
  };
  // On a team's custom domain, member pages open on Calla itself: their own links are user paths,
  // which the custom domain would map under the team instead.
  memberBaseUrl?: string;
};

export default function TeamPublicView({ team, labels, memberBaseUrl = "" }: Props) {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12">
      <div className="border-subtle bg-default mb-8 rounded-xl border p-6">
        <Avatar size="lg" alt={team.name} imageSrc={team.logoUrl ?? undefined} />
        <h1 className="font-cal text-emphasis mt-4 text-2xl" data-testid="team-name">
          {team.name}
        </h1>
        {team.bio && <p className="text-default mt-2 whitespace-pre-line text-sm">{team.bio}</p>}
      </div>

      {team.eventTypes.length > 0 ? (
        <ul className="border-subtle divide-subtle divide-y overflow-hidden rounded-lg border">
          {team.eventTypes.map((eventType) => (
            <li key={eventType.id}>
              <Link
                href={`/team/${team.slug}/${eventType.slug}`}
                prefetch={false}
                className="bg-default hover:bg-cal-muted focus-visible:bg-cal-muted group flex items-start gap-4 p-5 transition focus-visible:outline-none"
                data-testid="team-event-type">
                <div className="min-w-0 flex-1">
                  <h2 className="text-emphasis text-sm font-semibold">{eventType.title}</h2>
                  {eventType.description && (
                    <p className="text-subtle mt-1 line-clamp-2 text-sm">{eventType.description}</p>
                  )}
                  <p className="text-subtle mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    <span className="inline-flex items-center gap-1">
                      <Icon name="clock" className="h-3.5 w-3.5" />
                      {eventType.length} {labels.minutes}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Icon name="users" className="h-3.5 w-3.5" />
                      {eventType.schedulingType === "COLLECTIVE" ? labels.collective : labels.roundRobin}
                    </span>
                  </p>
                </div>
                <Icon
                  name="arrow-right"
                  className="text-emphasis mt-0.5 h-4 w-4 shrink-0 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-subtle text-center text-sm">{labels.nothingToBook}</p>
      )}

      {team.members.length > 0 && (
        <section className="mt-10">
          <h2 className="text-emphasis text-sm font-semibold">{labels.bookMember}</h2>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {team.members.map((member) => (
              <li key={member.id}>
                <Link
                  href={`${memberBaseUrl}/${member.username}`}
                  prefetch={false}
                  className="border-subtle bg-default hover:bg-cal-muted focus-visible:bg-cal-muted flex items-center gap-3 rounded-lg border p-3 transition focus-visible:outline-none">
                  <Avatar
                    size="sm"
                    alt={member.name ?? member.username ?? ""}
                    imageSrc={member.avatarUrl ?? undefined}
                  />
                  <span className="text-emphasis truncate text-sm font-medium">
                    {member.name || member.username}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
