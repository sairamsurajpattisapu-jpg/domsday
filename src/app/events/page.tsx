"use client";

import { DemoNotice } from "@/components/DemoNotice";
import { useEffect, useState } from "react";
import { Search, SlidersHorizontal, MapPin } from "lucide-react";
import type { CatalogEvent } from "@/lib/store";
import { EventCard } from "@/components/EventCard";
import { useCity } from "@/components/Providers";

export default function EventsListingPage() {
  const { city, setCity } = useCity();
  const [events, setEvents] = useState<CatalogEvent[]>([]);
  const [offline, setOffline] = useState(false);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [language, setLanguage] = useState("ALL");
  const [category, setCategory] = useState("ALL");
  const [date, setDate] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      if (language !== "ALL") params.set("language", language);
      if (category !== "ALL") params.set("category", category);
      if (city !== "ALL") params.set("venue", city);
      if (date) params.set("date", date);

      const res = await fetch(`/api/events?${params.toString()}`, {
        signal: controller.signal,
      });
      setOffline(res.status === 503);
      if (res.ok) {
        const data = await res.json();
        setEvents(data.events || []);
      }
      setLoading(false);
    }
    load().catch(() => setLoading(false));
    return () => controller.abort();
  }, [q, language, category, city, date]);

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-12 sm:px-6">
      <div className="mb-8 border-b border-[#292929] pb-6">
        <h1 className="text-2xl font-semibold text-[#F5F5F5] sm:text-3xl">
          Movies &amp; Events
        </h1>
        <p className="mt-1 text-sm text-[#A3A3A3]">
          Published screenings and fan events in Visakhapatnam.
        </p>
      </div>

      {/* Filters */}
      <div className="surface-card mb-10 grid gap-3 rounded-xl p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative">
          <Search className="absolute left-3 top-3 h-4 w-4 text-[#A3A3A3]" />
          <input
            type="text"
            placeholder="Search events or theatres..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="w-full rounded-lg border border-[#292929] bg-[#111111] py-2 pl-9 pr-3 text-sm text-[#F5F5F5] placeholder-[#A3A3A3] focus:border-[#00B86B] focus:outline-none"
          />
        </div>

        <select
          value={language}
          onChange={(e) => setLanguage(e.target.value)}
          className="rounded-lg border border-[#292929] bg-[#111111] px-3 py-2 text-sm text-[#F5F5F5] focus:border-[#00B86B] focus:outline-none"
        >
          <option value="ALL">All Languages</option>
          <option value="Telugu">Telugu</option>
          <option value="English">English</option>
        </select>

        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded-lg border border-[#292929] bg-[#111111] px-3 py-2 text-sm text-[#F5F5F5] focus:border-[#00B86B] focus:outline-none"
        >
          <option value="ALL">All Categories</option>
          <option value="Fan Show">Fan Show</option>
          <option value="Feature Film">Feature Film</option>
        </select>

        <select
          value={city}
          onChange={(e) => setCity(e.target.value)}
          className="rounded-lg border border-[#292929] bg-[#111111] px-3 py-2 text-sm text-[#F5F5F5] focus:border-[#00B86B] focus:outline-none"
        >
          <option value="Visakhapatnam">Visakhapatnam</option>
          <option value="ALL">All Cities</option>
        </select>

        <div className="flex items-center gap-2">
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full rounded-lg border border-[#292929] bg-[#111111] px-3 py-2 text-sm text-[#F5F5F5] focus:border-[#00B86B] focus:outline-none"
          />
          {(q ||
            language !== "ALL" ||
            category !== "ALL" ||
            city !== "Visakhapatnam" ||
            date) && (
            <button
              onClick={() => {
                setQ("");
                setLanguage("ALL");
                setCategory("ALL");
                setCity("Visakhapatnam");
                setDate("");
              }}
              className="rounded-lg border border-[#292929] bg-[#111111] p-2 text-[#A3A3A3] hover:text-[#F5F5F5]"
              title="Reset filters"
            >
              <SlidersHorizontal className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-96 animate-pulse rounded-xl border border-[#292929] bg-[#171717]"
            />
          ))}
        </div>
      ) : offline ? <DemoNotice /> : events.length === 0 ? (
        <div className="surface-card rounded-xl p-12 text-center text-sm text-[#A3A3A3]">
          No published movies or events match your current filters.
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {events.map((ev) => (
            <EventCard key={ev.id} event={ev} />
          ))}
        </div>
      )}

      {/* Cinemas Directory */}
      <section id="cinemas" className="mt-20 border-t border-[#292929] pt-14">
        <h2 className="text-xl font-semibold text-[#F5F5F5] sm:text-2xl">
          Cinemas
        </h2>
        <p className="mt-1 text-sm text-[#A3A3A3]">
          Verified venue listings configured for Jai Cinema Vizag.
        </p>

        <div className="mt-6 grid gap-6 md:grid-cols-2">
          {events.filter((e) => e.fanShowMeta?.theatre).length === 0 ? (
            <div className="surface-card rounded-xl p-6 text-sm text-[#A3A3A3]">
              No cinema venues are currently published.
            </div>
          ) : (
            events
              .filter((e) => e.fanShowMeta?.theatre)
              .map((ev) => (
                <div key={ev.id} className="surface-card rounded-xl p-6">
                  <div className="flex items-center gap-2 text-xs text-[#00B86B]">
                    <MapPin className="h-3.5 w-3.5" />{" "}
                    {ev.fanShowMeta!.city}
                  </div>
                  <h3 className="mt-2 text-lg font-semibold text-[#F5F5F5]">
                    {ev.fanShowMeta!.theatre}
                  </h3>
                  <p className="mt-1 text-sm text-[#A3A3A3]">
                    {ev.title} &middot; {ev.fanShowMeta!.dateLabel} &middot;{" "}
                    {ev.fanShowMeta!.showtimeLabel} &middot; {ev.language}{" "}
                    {ev.fanShowMeta!.format}
                  </p>
                </div>
              ))
          )}
        </div>
      </section>
    </div>
  );
}
