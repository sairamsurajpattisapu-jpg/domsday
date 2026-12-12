import { readCatalog } from "@/lib/availability";
import { DemoNotice } from "@/components/DemoNotice";
import { previewEvent } from "@/lib/store";
import Link from "next/link";
import { listEvents } from "@/lib/store";
import { Calendar, Clock, MapPin } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function FanShowsPage() {
  const live = await readCatalog(() => listEvents({ fanShowsOnly: true }));
  const fanShows = live ?? [previewEvent];

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-12 sm:px-6">
      {!live && <DemoNotice />}
      <div className="mb-10 border-b border-[#292929] pb-6">
        <p className="text-xs font-medium uppercase tracking-wider text-[#00B86B]">
          Jai Cinema Vizag
        </p>
        <h1 className="mt-1 text-2xl font-semibold text-[#F5F5F5] sm:text-3xl">
          Fan Shows
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-[#A3A3A3]">
          Special fan screenings and community cinema events organized in
          Visakhapatnam.
        </p>
      </div>

      {fanShows.length === 0 ? (
        <div className="surface-card rounded-xl p-12 text-center text-sm text-[#A3A3A3]">
          No upcoming fan shows are currently published.
        </div>
      ) : (
        <div className="space-y-6">
          {fanShows.map((ev) => {
            const meta = ev.fanShowMeta;
            return (
              <div
                key={ev.id}
                className="surface-card overflow-hidden rounded-xl md:grid md:grid-cols-12"
              >
                <div className="border-b border-[#292929] bg-[#111111] md:col-span-4 md:border-b-0 md:border-r">
                  {ev.posterUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={ev.posterUrl}
                      alt={ev.title}
                      className="h-full min-h-[260px] w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full min-h-[260px] flex-col justify-between p-6">
                      <span className="text-xs uppercase tracking-[0.2em] text-[#A3A3A3]">
                        {meta?.organizer || "JAI CINEMA VIZAG"}
                      </span>
                      <h2 className="font-display text-3xl leading-tight text-[#F5F5F5]">
                        {ev.title}
                      </h2>
                      <span className="text-xs text-[#00B86B]">
                        {meta?.format || ev.language}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex flex-col justify-between p-6 sm:p-8 md:col-span-8">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[#00B86B]">
                        {meta?.organizer || "Jai Cinema Vizag"}
                      </span>
                      <span className="rounded-md border border-[#292929] bg-[#111111] px-2.5 py-1 text-xs text-[#A3A3A3]">
                        {meta?.availabilityLabel || ev.status.replace("_", " ")}
                      </span>
                    </div>

                    <h2 className="mt-2 text-2xl font-semibold text-[#F5F5F5]">
                      {ev.title}
                    </h2>
                    <p className="mt-3 text-sm leading-relaxed text-[#A3A3A3]">
                      {ev.synopsis}
                    </p>

                    {meta && (
                      <div className="mt-6 grid gap-3 rounded-lg border border-[#292929] bg-[#111111] p-4 text-xs text-[#F5F5F5] sm:grid-cols-3">
                        <div className="flex items-center gap-2">
                          <MapPin className="h-4 w-4 text-[#00B86B]" />
                          <span>
                            {meta.theatre}, {meta.city}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Calendar className="h-4 w-4 text-[#A3A3A3]" />
                          <span>
                            {meta.dateLabel} &middot; {meta.showtimeLabel}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Clock className="h-4 w-4 text-[#A3A3A3]" />
                          <span>
                            {meta.format}
                            {meta.arrivalTime
                              ? ` · Arrive ${meta.arrivalTime}`
                              : ""}
                          </span>
                        </div>
                      </div>
                    )}

                    {meta?.activities && meta.activities.length > 0 && (
                      <div className="mt-4 flex flex-wrap gap-2">
                        {meta.activities.map((act) => (
                          <span
                            key={act}
                            className="rounded-md border border-[#292929] bg-[#111111] px-2.5 py-1 text-xs text-[#A3A3A3]"
                          >
                            {act}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-[#292929] pt-5">
                    {meta?.externalBookingUrl ? (
                      <a
                        href={meta.externalBookingUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="btn-primary rounded-lg px-5 py-2.5 text-xs"
                      >
                        Book Fan Show Tickets
                      </a>
                    ) : (
                      <Link
                        href={`/events/${ev.slug}`}
                        className="btn-primary rounded-lg px-5 py-2.5 text-xs"
                      >
                        View Event &amp; Showtimes
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
