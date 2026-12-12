"use client";

import Link from "next/link";
import { Calendar, MapPin, ArrowRight } from "lucide-react";
import type { CatalogEvent, CatalogPromotion } from "@/lib/store";
import { EventCard } from "@/components/EventCard";
import { BRAND_CONFIG } from "@/config/brand";

export function HomeClient({
  preview,
  featured,
  featuredShowId,
  nowShowing,
  comingSoon,
}: {
  preview?: boolean;
  featured: CatalogEvent | null;
  featuredShowId?: string | null;
  nowShowing: CatalogEvent[];
  comingSoon: CatalogEvent[];
  promotions: CatalogPromotion[];
}) {
  const allEvents = [...nowShowing, ...comingSoon];
  const fanShows = allEvents.filter((e) => e.isFanShow);
  const meta = featured?.fanShowMeta;

  // Derive unique theatres from authoritative published events
  const theatres = Array.from(
    new Map(
      allEvents
        .filter((e) => e.fanShowMeta?.theatre)
        .map((e) => [
          e.fanShowMeta!.theatre,
          {
            name: e.fanShowMeta!.theatre,
            city: e.fanShowMeta!.city,
            eventSlug: e.slug,
            eventTitle: e.title,
            dateLabel: e.fanShowMeta!.dateLabel,
            showtimeLabel: e.fanShowMeta!.showtimeLabel,
            language: e.language,
            format: e.fanShowMeta!.format,
          },
        ])
    ).values()
  );

  return (
    <div className="space-y-20 pb-24">
      {/* 1. FEATURED EVENT HERO */}
      {featured ? (
        <section className="border-b border-[#292929] bg-[#111111]">
          <div className="mx-auto grid max-w-[1360px] items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:py-20">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#292929] bg-[#171717] px-3.5 py-1 text-[11px] font-medium uppercase tracking-[0.2em] text-[#A3A3A3]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#00B86B]" />
                JAI CINEMA PRESENTS
              </div>

              <h1 className="mt-5 font-display text-4xl leading-[1.06] tracking-tight text-[#F5F5F5] sm:text-6xl">
                {featured.title.toUpperCase()}
              </h1>

              {meta && (
                <>
                  <p className="mt-3 text-sm font-medium uppercase tracking-[0.22em] text-[#00B86B]">
                    {meta.eventTitle}
                  </p>

                  <div className="mt-6 space-y-2 border-l-2 border-[#00B86B] pl-4 text-sm text-[#F5F5F5]">
                    <div className="flex items-center gap-2 font-medium">
                      <Calendar className="h-4 w-4 text-[#A3A3A3]" />
                      <span>
                        {meta.dateLabel.toUpperCase()} &middot;{" "}
                        {meta.showtimeLabel.replace(" IST", "")}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[#A3A3A3]">
                      <MapPin className="h-4 w-4 text-[#00B86B]" />
                      <span>
                        {meta.theatre.toUpperCase()} &middot; {meta.city}
                      </span>
                    </div>
                    <div className="font-mono text-xs uppercase tracking-wider text-[#A3A3A3]">
                      {featured.language.toUpperCase()} &middot;{" "}
                      {meta.format.toUpperCase()}
                    </div>
                  </div>
                </>
              )}

              <p className="mt-6 max-w-xl text-sm leading-relaxed text-[#A3A3A3]">
                {featured.synopsis}
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  href={
                    preview ? "/demo" : featuredShowId
                      ? `/shows/${featuredShowId}/seats`
                      : `/events/${featured.slug}`
                  }
                  className="btn-primary inline-flex items-center gap-2 rounded-lg px-6 py-3 text-sm"
                >
                  {preview ? "Try demo" : "Book Tickets"}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href={`/events/${featured.slug}`}
                  className="btn-secondary inline-flex items-center gap-2 rounded-lg px-6 py-3 text-sm"
                >
                  Event Details
                </Link>
              </div>
            </div>

            {/* Editorial Poster Frame */}
            <div className="lg:col-span-5">
              <div className="surface-card mx-auto max-w-sm overflow-hidden rounded-xl">
                {featured.posterUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={featured.posterUrl}
                    alt={featured.title}
                    className="aspect-[2/3] w-full object-cover"
                  />
                ) : (
                  <div className="flex aspect-[4/5] flex-col justify-between bg-[#171717] p-8">
                    <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.2em] text-[#A3A3A3]">
                      <span>{meta?.organizer || BRAND_CONFIG.name}</span>
                      <span className="text-[#00B86B]">
                        {featured.language} &middot; {meta?.format}
                      </span>
                    </div>
                    <div>
                      <p className="text-xs uppercase tracking-[0.22em] text-[#A3A3A3]">
                        {meta?.eventTitle || "Fan Show"}
                      </p>
                      <h2 className="mt-3 font-display text-4xl leading-none text-[#F5F5F5]">
                        {featured.title}
                      </h2>
                    </div>
                    <div className="space-y-1 border-t border-[#292929] pt-4 text-xs text-[#A3A3A3]">
                      <div className="font-medium text-[#F5F5F5]">
                        {meta?.theatre}
                      </div>
                      <div>
                        {meta?.dateLabel} &middot; {meta?.showtimeLabel}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      ) : (
        <section className="border-b border-[#292929] bg-[#111111]">
          <div className="mx-auto max-w-[1360px] px-4 py-20 sm:px-6">
            <p className="text-xs uppercase tracking-[0.2em] text-[#A3A3A3]">
              {BRAND_CONFIG.name} &middot; {BRAND_CONFIG.location}
            </p>
            <h1 className="mt-3 font-display text-4xl text-[#F5F5F5] sm:text-5xl">
              {BRAND_CONFIG.tagline}
            </h1>
            <p className="mt-4 max-w-lg text-sm text-[#A3A3A3]">
              No featured events are currently published.
            </p>
          </div>
        </section>
      )}

      {/* 2. UPCOMING FAN SHOWS */}
      {fanShows.length > 0 && (
        <section className="mx-auto max-w-[1360px] px-4 sm:px-6">
          <div className="mb-8 flex items-end justify-between border-b border-[#292929] pb-4">
            <div>
              <h2 className="text-xl font-semibold text-[#F5F5F5] sm:text-2xl">
                Upcoming Fan Shows
              </h2>
              <p className="mt-1 text-sm text-[#A3A3A3]">
                Special fan screenings in Visakhapatnam.
              </p>
            </div>
            <Link
              href="/fan-shows"
              className="text-xs font-medium text-[#A3A3A3] hover:text-[#F5F5F5]"
            >
              View all &rarr;
            </Link>
          </div>

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {fanShows.map((ev) => (
              <EventCard key={ev.id} event={ev} />
            ))}
          </div>
        </section>
      )}

      {/* 3. NOW SHOWING (Only rendered when genuine published movies exist) */}
      {nowShowing.length > 0 && (
        <section className="mx-auto max-w-[1360px] px-4 sm:px-6">
          <div className="mb-8 flex items-end justify-between border-b border-[#292929] pb-4">
            <div>
              <h2 className="text-xl font-semibold text-[#F5F5F5] sm:text-2xl">
                Now Showing
              </h2>
            </div>
            <Link
              href="/events?status=NOW_SHOWING"
              className="text-xs font-medium text-[#A3A3A3] hover:text-[#F5F5F5]"
            >
              View all &rarr;
            </Link>
          </div>

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {nowShowing.map((ev) => (
              <EventCard key={ev.id} event={ev} />
            ))}
          </div>
        </section>
      )}

      {/* 4. BROWSE CINEMAS */}
      {theatres.length > 0 && (
        <section className="mx-auto max-w-[1360px] px-4 sm:px-6">
          <div className="mb-8 flex items-end justify-between border-b border-[#292929] pb-4">
            <div>
              <h2 className="text-xl font-semibold text-[#F5F5F5] sm:text-2xl">
                Browse Cinemas
              </h2>
              <p className="mt-1 text-sm text-[#A3A3A3]">
                Theatres hosting published Jai Cinema Vizag events.
              </p>
            </div>
            <Link
              href="/events#cinemas"
              className="text-xs font-medium text-[#A3A3A3] hover:text-[#F5F5F5]"
            >
              All cinemas &rarr;
            </Link>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            {theatres.map((t) => (
              <Link
                key={t.name}
                href={`/events/${t.eventSlug}`}
                className="surface-card-hover rounded-xl p-6"
              >
                <div className="flex items-center gap-2 text-xs text-[#00B86B]">
                  <MapPin className="h-3.5 w-3.5" />
                  {t.city}
                </div>
                <h3 className="mt-2 text-lg font-semibold text-[#F5F5F5]">
                  {t.name}
                </h3>
                <p className="mt-1 text-sm text-[#A3A3A3]">
                  {t.eventTitle} &middot; {t.dateLabel} &middot;{" "}
                  {t.showtimeLabel} &middot; {t.language} {t.format}
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* 5. ABOUT JAI CINEMA */}
      <section className="mx-auto max-w-[1360px] px-4 sm:px-6">
        <div className="surface-card flex flex-col justify-between gap-6 rounded-xl p-8 md:flex-row md:items-center">
          <div className="max-w-2xl">
            <p className="text-xs font-medium uppercase tracking-wider text-[#00B86B]">
              About Jai Cinema
            </p>
            <h2 className="mt-2 text-xl font-semibold text-[#F5F5F5] sm:text-2xl">
              Bringing Vizag movie fans together.
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#A3A3A3]">
              Jai Cinema Vizag organizes special fan screenings and connects
              local audiences in Visakhapatnam with memorable cinema events.
            </p>
          </div>
          <Link
            href="/about"
            className="btn-secondary shrink-0 rounded-lg px-5 py-2.5 text-sm"
          >
            Learn More
          </Link>
        </div>
      </section>
    </div>
  );
}
