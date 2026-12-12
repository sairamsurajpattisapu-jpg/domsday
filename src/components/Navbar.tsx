"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import { BRAND_CONFIG } from "@/config/brand";
import { useCity } from "@/components/Providers";
import {
  MapPin,
  Search,
  User,
  LogOut,
  Menu,
  X,
  Film,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { CatalogEvent } from "@/lib/store";

const CITIES = [
  { label: "Visakhapatnam", value: "Visakhapatnam" },
  { label: "All Cities", value: "ALL" },
];

export function Navbar() {
  const { data: session } = useSession();
  const { city, setCity } = useCity();
  const pathname = usePathname();
  const router = useRouter();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<CatalogEvent[]>([]);

  const isOrganiser =
    session?.user?.role === "ADMIN" || session?.user?.role === "ORGANISER";

  useEffect(() => {
    if (!searchOpen) return;
    const t = setTimeout(async () => {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      const res = await fetch(`/api/events?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setResults(data.events || []);
      }
    }, 180);
    return () => clearTimeout(t);
  }, [query, searchOpen]);

  const navLinks = [
    { label: "Movies", href: "/events" },
    { label: "Fan Shows", href: "/fan-shows" },
    { label: "Cinemas", href: "/events#cinemas" },
  ];

  return (
    <>
      <header className="sticky top-0 z-50 border-b border-[#292929] bg-[#090909]/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between px-4 sm:px-6">
          {/* Left: Wordmark */}
          <Link
            href="/"
            className="flex items-center gap-2.5 text-sm font-semibold tracking-[0.18em] text-[#F5F5F5]"
          >
            <span className="h-2 w-2 rounded-full bg-[#00B86B]" />
            <span>{BRAND_CONFIG.name}</span>
          </Link>

          {/* Centre: 3 primary links */}
          <nav
            aria-label="Main navigation"
            className="hidden items-center gap-8 text-sm md:flex"
          >
            {navLinks.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.label}
                  href={item.href}
                  className={`transition-colors ${
                    active
                      ? "font-medium text-[#F5F5F5]"
                      : "text-[#A3A3A3] hover:text-[#F5F5F5]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Right: Search, Location, Account */}
          <div className="hidden items-center gap-3 md:flex">
            <button
              onClick={() => setSearchOpen(true)}
              aria-label="Search events"
              className="flex items-center gap-2 rounded-lg border border-[#292929] bg-[#171717] px-3 py-1.5 text-xs text-[#A3A3A3] transition hover:border-[#3a3a3a] hover:text-[#F5F5F5]"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Search</span>
            </button>

            <div className="flex items-center gap-1.5 rounded-lg border border-[#292929] bg-[#171717] px-2.5 py-1.5 text-xs text-[#F5F5F5]">
              <MapPin className="h-3.5 w-3.5 text-[#00B86B]" />
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                aria-label="Select city"
                className="cursor-pointer bg-transparent text-xs text-[#F5F5F5] focus:outline-none"
              >
                {CITIES.map((c) => (
                  <option
                    key={c.value}
                    value={c.value}
                    className="bg-[#171717] text-[#F5F5F5]"
                  >
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            {isOrganiser && (
              <Link
                href="/admin"
                className="rounded-lg border border-[#292929] bg-[#171717] px-3 py-1.5 text-xs font-medium text-[#00B86B] hover:border-[#00B86B]/50"
              >
                Admin
              </Link>
            )}

            {session?.user ? (
              <div className="flex items-center gap-2">
                <Link
                  href="/my-tickets"
                  className="flex items-center gap-1.5 rounded-lg border border-[#292929] bg-[#171717] px-3 py-1.5 text-xs font-medium text-[#F5F5F5] hover:border-[#3a3a3a]"
                >
                  <User className="h-3.5 w-3.5 text-[#00B86B]" />
                  Account
                </Link>
                <button
                  onClick={() => signOut({ callbackUrl: "/" })}
                  aria-label="Sign out"
                  className="rounded-lg border border-[#292929] p-1.5 text-[#A3A3A3] hover:text-[#F5F5F5]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <Link
                href="/login"
                className="btn-primary rounded-lg px-3.5 py-1.5 text-xs"
              >
                Sign In
              </Link>
            )}
          </div>

          {/* Mobile controls */}
          <div className="flex items-center gap-2 md:hidden">
            <button
              onClick={() => setSearchOpen(true)}
              aria-label="Search"
              className="rounded-lg border border-[#292929] bg-[#171717] p-2 text-[#F5F5F5]"
            >
              <Search className="h-4 w-4" />
            </button>
            <button
              onClick={() => setMobileOpen(!mobileOpen)}
              aria-label="Toggle menu"
              className="rounded-lg border border-[#292929] bg-[#171717] p-2 text-[#F5F5F5]"
            >
              {mobileOpen ? (
                <X className="h-4 w-4" />
              ) : (
                <Menu className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="border-t border-[#292929] bg-[#111111] px-4 py-4 md:hidden">
            <div className="flex flex-col gap-3 text-sm">
              {navLinks.map((item) => (
                <Link
                  key={item.label}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="text-[#F5F5F5]"
                >
                  {item.label}
                </Link>
              ))}
              <Link
                href="/my-tickets"
                onClick={() => setMobileOpen(false)}
                className="text-[#A3A3A3]"
              >
                My Tickets
              </Link>
              {isOrganiser && (
                <Link
                  href="/admin"
                  onClick={() => setMobileOpen(false)}
                  className="text-[#00B86B]"
                >
                  Admin Dashboard
                </Link>
              )}
              <Link
                href="/login"
                onClick={() => setMobileOpen(false)}
                className="btn-primary mt-1 rounded-lg py-2.5 text-center text-xs"
              >
                {session?.user ? "Account" : "Sign In"}
              </Link>
            </div>
          </div>
        )}
      </header>

      {/* Search Dialog */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 px-4 pt-20 backdrop-blur-sm"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="surface-card w-full max-w-xl overflow-hidden rounded-xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-[#292929] px-4 py-3.5">
              <Search className="h-4 w-4 text-[#A3A3A3]" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search events, theatres, or formats..."
                className="flex-1 bg-transparent text-sm text-[#F5F5F5] placeholder-[#A3A3A3] focus:outline-none"
              />
              <button
                onClick={() => setSearchOpen(false)}
                aria-label="Close search"
                className="rounded p-1 text-[#A3A3A3] hover:text-[#F5F5F5]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto p-2">
              {results.length === 0 ? (
                <div className="py-8 text-center text-sm text-[#A3A3A3]">
                  No published events match your search.
                </div>
              ) : (
                results.map((ev) => (
                  <button
                    key={ev.id}
                    onClick={() => {
                      setSearchOpen(false);
                      router.push(`/events/${ev.slug}`);
                    }}
                    className="flex w-full items-center gap-3 rounded-lg p-2.5 text-left transition hover:bg-[#202020]"
                  >
                    <div className="flex h-11 w-8 shrink-0 items-center justify-center rounded border border-[#292929] bg-[#111111]">
                      {ev.posterUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={ev.posterUrl}
                          alt={ev.title}
                          className="h-full w-full rounded object-cover"
                        />
                      ) : (
                        <Film className="h-4 w-4 text-[#A3A3A3]" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-[#F5F5F5]">
                        {ev.title}
                      </div>
                      <div className="text-xs text-[#A3A3A3]">
                        {ev.fanShowMeta
                          ? `${ev.fanShowMeta.theatre} · ${ev.fanShowMeta.dateLabel}`
                          : `${ev.category} · ${ev.language}`}
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
