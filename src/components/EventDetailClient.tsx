"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Calendar, Clock, MapPin, Film, Play, X } from "lucide-react";
import type { CatalogEvent, CatalogShow } from "@/lib/store";
import { useCity } from "@/components/Providers";

export function EventDetailClient({
  event,
  shows,
}: {
  event: CatalogEvent;
  shows: CatalogShow[];
}) {
  const { city, setCity } = useCity();
  const [formatFilter, setFormatFilter] = useState("ALL");
  const [dateFilter, setDateFilter] = useState("ALL");
  const [trailerOpen, setTrailerOpen] = useState(false);

  const uniqueFormats = useMemo(
    () => Array.from(new Set(shows.map((s) => s.format))),
    [shows]
  );

  const uniqueDates = useMemo(
    () =>
      Array.from(
        new Set(
          shows.map((s) =>
            new Date(s.startTime).toLocaleDateString("en-IN", {
              weekday: "short",
              month: "short",
              day: "numeric",
            })
          )
        )
      ),
    [shows]
  );

  const filteredShows = useMemo(() => {
    return shows.filter((s) => {
      if (city !== "ALL" && s.venueCity.toLowerCase() !== city.toLowerCase()) {
        return false;
      }
      if (formatFilter !== "ALL" && s.format !== formatFilter) {
        return false;
      }
      if (dateFilter !== "ALL") {
        const d = new Date(s.startTime).toLocaleDateString("en-IN", {
          weekday: "short",
          month: "short",
          day: "numeric",
        });
        if (d !== dateFilter) return false;
      }
      return true;
    });
  }, [shows, city, formatFilter, dateFilter]);

  const meta = event.fanShowMeta;

  return (
    <div className="pb-24">
      <section className="border-b border-[#292929] bg-[#111111]">
        <div className="mx-auto flex max-w-[1360px] flex-col gap-8 px-4 py-12 sm:px-6 md:flex-row md:items-end">
          <div className="surface-card h-80 w-56 shrink-0 overflow-hidden rounded-xl">
            {event.posterUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={event.posterUrl}
                alt={event.title}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full flex-col justify-between p-5">
                <span className="text-[11px] uppercase tracking-[0.2em] text-[#A3A3A3]">
                  {meta?.organizer || "JAI CINEMA VIZAG"}
                </span>
                <div className="font-display text-2xl leading-tight text-[#F5F5F5]">
                  {event.title}
                </div>
                <span className="text-xs text-[#00B86B]">
                  {meta?.format || event.language}
                </span>
              </div>
            )}
          </div>

          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-[#00B86B] px-2.5 py-1 text-[11px] font-semibold text-[#090909]">
                {event.isFanShow ? "Fan Show" : event.status.replace("_", " ")}
              </span>
              {event.rating && (
                <span className="rounded-md border border-[#292929] bg-[#171717] px-2.5 py-1 text-[11px] text-[#F5F5F5]">
                  {event.rating}
                </span>
              )}
              <span className="rounded-md border border-[#292929] bg-[#171717] px-2.5 py-1 text-[11px] text-[#A3A3A3]">
                {event.language}
              </span>
            </div>

            <h1 className="mt-4 font-display text-3xl text-[#F5F5F5] sm:text-5xl">
              {event.title}
            </h1>
            {event.subtitle && (
              <p className="mt-2 text-sm text-[#A3A3A3]">{event.subtitle}</p>
            )}

            <div className="mt-4 flex flex-wrap gap-6 text-sm text-[#A3A3A3]">
              <span className="flex items-center gap-2">
                <Film className="h-4 w-4 text-[#00B86B]" />
                {meta?.format || event.category}
              </span>
              {event.durationMin && (
                <span className="flex items-center gap-2">
                  <Clock className="h-4 w-4" />
                  {event.durationMin} mins
                </span>
              )}
              <span className="flex items-center gap-2">
                <Calendar className="h-4 w-4" />
                {meta
                  ? `${meta.dateLabel} · ${meta.showtimeLabel}`
                  : event.releaseDate
                  ? new Date(event.releaseDate).toLocaleDateString("en-IN", {
                      dateStyle: "long",
                    })
                  : "Date TBA"}
              </span>
            </div>

            <div className="mt-7 flex flex-wrap gap-3">
              {meta?.externalBookingUrl ? (
                <a
                  href={meta.externalBookingUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-primary rounded-lg px-6 py-2.5 text-sm"
                >
                  Book Tickets
                </a>
              ) : shows.length === 1 ? (
                <Link
                  href={`/shows/${shows[0].id}/seats`}
                  className="btn-primary rounded-lg px-6 py-2.5 text-sm"
                >
                  Book Tickets
                </Link>
              ) : (
                shows.length > 1 && (
                  <a
                    href="#showtimes"
                    className="btn-primary rounded-lg px-6 py-2.5 text-sm"
                  >
                    Book Tickets
                  </a>
                )
              )}
              {event.trailerUrl && (
                <button
                  onClick={() => setTrailerOpen(true)}
                  className="btn-secondary inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm"
                >
                  <Play className="h-4 w-4 text-[#00B86B]" />
                  Watch Trailer
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto mt-12 grid max-w-[1360px] gap-10 px-4 sm:px-6 lg:grid-cols-3">
        <div className="space-y-8 lg:col-span-1">
          <div>
            <h2 className="text-lg font-semibold text-[#F5F5F5]">
              Event Overview
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#A3A3A3]">
              {event.synopsis}
            </p>
          </div>

          {meta && (
            <div className="surface-card space-y-3 rounded-xl p-5 text-xs text-[#A3A3A3]">
              <h3 className="text-sm font-semibold text-[#F5F5F5]">
                Screening Details
              </h3>
              <div>
                Organizer:{" "}
                <strong className="text-[#F5F5F5]">{meta.organizer}</strong>
              </div>
              <div>
                Theatre:{" "}
                <strong className="text-[#F5F5F5]">
                  {meta.theatre}, {meta.city}
                </strong>
              </div>
              <div>
                Date &amp; Time:{" "}
                <strong className="text-[#F5F5F5]">
                  {meta.dateLabel} at {meta.showtimeLabel}
                </strong>
              </div>
              <div>
                Format:{" "}
                <strong className="text-[#F5F5F5]">{meta.format}</strong>
              </div>
              {meta.arrivalTime && (
                <div>
                  Audience Arrival:{" "}
                  <strong className="text-[#00B86B]">{meta.arrivalTime}</strong>
                </div>
              )}
              {meta.activities && meta.activities.length > 0 && (
                <div className="pt-2">
                  <div className="mb-2 font-medium text-[#F5F5F5]">
                    Special Activities
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {meta.activities.map((a) => (
                      <span
                        key={a}
                        className="rounded border border-[#292929] bg-[#111111] px-2 py-1 text-[11px] text-[#A3A3A3]"
                      >
                        {a}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Theatre & Showtime Selection */}
        <div id="showtimes" className="lg:col-span-2">
          <div className="surface-card rounded-xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#292929] pb-5">
              <div>
                <h2 className="text-lg font-semibold text-[#F5F5F5]">
                  Showtimes &amp; Theatres
                </h2>
                <p className="mt-1 text-xs text-[#A3A3A3]">
                  Select a published showtime to view seat availability.
                </p>
              </div>

              {shows.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  <select
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="rounded-lg border border-[#292929] bg-[#111111] px-3 py-1.5 text-xs text-[#F5F5F5] focus:border-[#00B86B] focus:outline-none"
                  >
                    <option value="Visakhapatnam">Visakhapatnam</option>
                    <option value="ALL">All Cities</option>
                  </select>

                  <select
                    value={formatFilter}
                    onChange={(e) => setFormatFilter(e.target.value)}
                    className="rounded-lg border border-[#292929] bg-[#111111] px-3 py-1.5 text-xs text-[#F5F5F5] focus:border-[#00B86B] focus:outline-none"
                  >
                    <option value="ALL">All Formats</option>
                    {uniqueFormats.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {uniqueDates.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  onClick={() => setDateFilter("ALL")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                    dateFilter === "ALL"
                      ? "bg-[#00B86B] text-[#090909]"
                      : "border border-[#292929] bg-[#111111] text-[#A3A3A3]"
                  }`}
                >
                  All Dates
                </button>
                {uniqueDates.map((d) => (
                  <button
                    key={d}
                    onClick={() => setDateFilter(d)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                      dateFilter === d
                        ? "bg-[#00B86B] text-[#090909]"
                        : "border border-[#292929] bg-[#111111] text-[#A3A3A3]"
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            )}

            {filteredShows.length === 0 ? (
              <div className="mt-6 rounded-lg border border-[#292929] bg-[#111111] p-8 text-center">
                <p className="text-sm font-medium text-[#F5F5F5]">
                  Booking opens soon.
                </p>
                <p className="mt-1 text-xs text-[#A3A3A3]">
                  Showtime and seat availability will appear here once ticket
                  sales open.
                </p>
                <Link href="/demo" className="mt-4 inline-block text-xs font-semibold text-[#00B86B] underline">
                  Explore the safe interactive demo
                </Link>
              </div>
            ) : (
              <div className="mt-6 space-y-3">
                {filteredShows.map((show) => (
                  <div
                    key={show.id}
                    className="flex flex-col justify-between gap-4 rounded-lg border border-[#292929] bg-[#111111] p-4 sm:flex-row sm:items-center"
                  >
                    <div>
                      <div className="flex items-center gap-1.5 text-xs text-[#00B86B]">
                        <MapPin className="h-3.5 w-3.5" />
                        {show.venueName} &middot; {show.venueCity}
                      </div>
                      <div className="mt-1 text-sm font-semibold text-[#F5F5F5]">
                        {show.screenName} &middot; {show.format}
                      </div>
                      <div className="mt-1 text-xs text-[#A3A3A3]">
                        From ₹{show.basePrice}
                      </div>
                    </div>

                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <div className="text-sm font-semibold text-[#F5F5F5]">
                          {new Date(show.startTime).toLocaleTimeString(
                            "en-IN",
                            { hour: "2-digit", minute: "2-digit" }
                          )}
                        </div>
                        <div className="text-xs text-[#A3A3A3]">
                          {new Date(show.startTime).toLocaleDateString(
                            "en-IN",
                            { month: "short", day: "numeric" }
                          )}
                        </div>
                      </div>

                      <Link
                        href={`/shows/${show.id}/seats`}
                        className="btn-primary rounded-lg px-4 py-2 text-xs"
                      >
                        Select Seats
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {trailerOpen && event.trailerUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setTrailerOpen(false)}
        >
          <div
            className="surface-card w-full max-w-4xl overflow-hidden rounded-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#292929] px-5 py-3">
              <span className="text-sm font-medium text-[#F5F5F5]">
                {event.title} — Trailer
              </span>
              <button
                onClick={() => setTrailerOpen(false)}
                className="rounded p-1 text-[#A3A3A3] hover:text-[#F5F5F5]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="aspect-video w-full bg-black">
              <iframe
                src={event.trailerUrl}
                title={`${event.title} Trailer`}
                className="h-full w-full"
                allowFullScreen
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
