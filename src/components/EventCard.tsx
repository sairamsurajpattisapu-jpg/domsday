"use client";

import Link from "next/link";
import type { CatalogEvent } from "@/lib/store";

export function EventCard({ event }: { event: CatalogEvent }) {
  const meta = event.fanShowMeta;

  return (
    <div className="surface-card-hover flex flex-col overflow-hidden rounded-xl">
      <Link
        href={`/events/${event.slug}`}
        className="relative block aspect-[2/3] w-full overflow-hidden border-b border-[#292929] bg-[#111111]"
      >
        {event.posterUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={event.posterUrl}
            alt={event.title}
            className="h-full w-full object-cover transition-transform duration-500 hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full flex-col justify-between p-6">
            <div className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#A3A3A3]">
              {meta?.organizer || "JAI CINEMA VIZAG"}
            </div>
            <div>
              <p className="text-xs font-medium text-[#00B86B]">
                {meta?.format || event.language}
              </p>
              <h3 className="mt-2 font-display text-3xl leading-tight text-[#F5F5F5]">
                {event.title}
              </h3>
            </div>
            <div className="border-t border-[#292929] pt-3 text-xs text-[#A3A3A3]">
              {meta
                ? `${meta.theatre} · ${meta.dateLabel}`
                : event.category}
            </div>
          </div>
        )}
      </Link>

      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          <Link href={`/events/${event.slug}`}>
            <h3 className="line-clamp-1 text-base font-semibold text-[#F5F5F5] hover:text-[#00B86B]">
              {event.title}
            </h3>
          </Link>
          <p className="mt-1 line-clamp-1 text-xs text-[#A3A3A3]">
            {meta
              ? `${meta.theatre} · ${meta.dateLabel} · ${meta.showtimeLabel}`
              : `${event.language} · ${event.category}`}
          </p>
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-[#292929] pt-3">
          <span className="text-xs text-[#A3A3A3]">
            {meta?.availabilityLabel || event.status.replace("_", " ")}
          </span>
          <Link
            href={`/events/${event.slug}`}
            className="btn-primary rounded-lg px-3.5 py-1.5 text-xs"
          >
            View Event
          </Link>
        </div>
      </div>
    </div>
  );
}
