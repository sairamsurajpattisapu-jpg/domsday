"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  QrCode,
  ShieldAlert,
  Ticket,
  IndianRupee,
  CheckCircle2,
  Lock,
  Plus,
  Star,
  Trash2,
  Edit3,
} from "lucide-react";
import type {
  ArtworkConfig,
  CatalogEvent,
  CatalogShow,
  RuntimeBooking,
  RuntimeMessageDelivery,
  RuntimeScanLog,
  RuntimeTicket,
} from "@/lib/store";
import { formatTicketSeatDisplay } from "@/lib/ticket-design";

interface EnrichedAdminTicket extends RuntimeTicket {
  seatDisplay?: string;
  seatClassDisplay?: string;
  purchaserName?: string;
  purchaserPhoneMasked?: string;
  paymentStatus?: string;
}

interface AdminStats {
  totalEvents: number;
  totalShows: number;
  totalBookings: number;
  totalTicketsIssued: number;
  generalTicketsSold: number;
  premiumTicketsSold: number;
  ticketsCheckedIn: number;
  remainingValidAdmissions: number;
  totalRevenueInr: number;
  refundedAmountInr: number;
  netCollectedInr: number;
  failedPaymentsCount: number;
  whatsappDeliveryFailures: number;
  invalidQrAttempts: number;
  duplicateScanAttempts: number;
  blockedAttempts: number;
  recentScans: RuntimeScanLog[];
}

export default function AdminDashboardPage() {
  const { data: session, status } = useSession();
  const [tab, setTab] = useState<
    "EVENTS" | "SHOWTIMES" | "BOOKINGS" | "FRAUD" | "ARTWORK"
  >("EVENTS");
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [events, setEvents] = useState<CatalogEvent[]>([]);
  const [shows, setShows] = useState<CatalogShow[]>([]);
  const [bookings, setBookings] = useState<RuntimeBooking[]>([]);
  const [tickets, setTickets] = useState<EnrichedAdminTicket[]>([]);
  const [deliveries, setDeliveries] = useState<RuntimeMessageDelivery[]>([]);
  const [attendeeQuery, setAttendeeQuery] = useState("");
  const [attendeeStatusFilter, setAttendeeStatusFilter] = useState<
    "ALL" | "VALID" | "USED" | "CANCELLED"
  >("ALL");
  const [editingTicket, setEditingTicket] = useState<EnrichedAdminTicket | null>(
    null
  );
  const [correctionName, setCorrectionName] = useState("");
  const [correctionReason, setCorrectionReason] = useState("");
  const [artwork, setArtwork] = useState<ArtworkConfig>({
    ticketFrontArtwork: null,
    ticketBackArtwork: null,
    eventPoster: null,
    eventWordmark: null,
    walletHeroImage: null,
    organizerLogo: null,
    updatedAt: null,
  });
  const [artworkSaving, setArtworkSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Event Editor
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [category, setCategory] = useState("Fan Show");
  const [language, setLanguage] = useState("Telugu");
  const [eventStatus, setEventStatus] = useState<
    "NOW_SHOWING" | "COMING_SOON" | "ARCHIVED"
  >("NOW_SHOWING");
  const [isFeatured, setIsFeatured] = useState(false);
  const [isFanShow, setIsFanShow] = useState(true);
  const [theatre, setTheatre] = useState("Sree Leelamahal");
  const [city, setCity] = useState("Visakhapatnam, Andhra Pradesh");
  const [dateLabel, setDateLabel] = useState("20 December 2026");
  const [showtimeLabel, setShowtimeLabel] = useState("06:00 PM IST");
  const [format, setFormat] = useState("2D");
  const [externalBookingUrl, setExternalBookingUrl] = useState("");
  const [posterUrl, setPosterUrl] = useState("");
  const [synopsis, setSynopsis] = useState("");

  // Showtime & Seating Configurator (empty prices until admin sets real values)
  const [showEventId, setShowEventId] = useState("");
  const [showVenue, setShowVenue] = useState("Sree Leelamahal");
  const [showCity, setShowCity] = useState("Visakhapatnam, Andhra Pradesh");
  const [showScreen, setShowScreen] = useState("Main Screen");
  const [showFormat, setShowFormat] = useState("2D");
  const [showStartTime, setShowStartTime] = useState("2026-12-20T18:00");
  const [basePrice, setBasePrice] = useState("");
  const [vipPrice, setVipPrice] = useState("");
  const [reclinerPrice, setReclinerPrice] = useState("");
  const [rows, setRows] = useState("");
  const [cols, setCols] = useState("");
  const [aisleAfterCol, setAisleAfterCol] = useState("");

  async function loadAll() {
    const [statsRes, eventsRes, showsRes, bookingsRes, artworkRes] =
      await Promise.all([
        fetch("/api/admin/stats"),
        fetch("/api/admin/events"),
        fetch("/api/admin/shows"),
        fetch("/api/admin/bookings"),
        fetch("/api/admin/artwork"),
      ]);
    if (!statsRes.ok) {
      setError("Administrator sign-in required.");
      return;
    }
    setStats(await statsRes.json());
    if (eventsRes.ok) {
      const evData = await eventsRes.json();
      setEvents(evData.events || []);
      if (!showEventId && evData.events?.[0]?.id) {
        setShowEventId(evData.events[0].id);
      }
    }
    if (showsRes.ok) {
      const shData = await showsRes.json();
      setShows(shData.shows || []);
    }
    if (bookingsRes.ok) {
      const bData = await bookingsRes.json();
      setBookings(bData.bookings || []);
      setTickets(bData.tickets || []);
      setDeliveries(bData.deliveries || []);
    }
    if (artworkRes.ok) {
      const aData = await artworkRes.json();
      if (aData.artwork) setArtwork(aData.artwork);
    }
  }

  useEffect(() => {
    if (status === "authenticated") {
      loadAll();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  function startEdit(ev: CatalogEvent) {
    setEditingId(ev.id);
    setTitle(ev.title);
    setSlug(ev.slug);
    setCategory(ev.category);
    setLanguage(ev.language);
    setEventStatus(ev.status);
    setIsFeatured(ev.isFeatured);
    setIsFanShow(Boolean(ev.isFanShow));
    setTheatre(ev.fanShowMeta?.theatre || "Sree Leelamahal");
    setCity(ev.fanShowMeta?.city || "Visakhapatnam, Andhra Pradesh");
    setDateLabel(ev.fanShowMeta?.dateLabel || "");
    setShowtimeLabel(ev.fanShowMeta?.showtimeLabel || "");
    setFormat(ev.fanShowMeta?.format || "2D");
    setExternalBookingUrl(ev.fanShowMeta?.externalBookingUrl || "");
    setPosterUrl(ev.posterUrl || "");
    setSynopsis(ev.synopsis);
  }

  function resetForm() {
    setEditingId(null);
    setTitle("");
    setSlug("");
    setPosterUrl("");
    setSynopsis("");
    setExternalBookingUrl("");
  }

  function handlePosterUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setPosterUrl(reader.result);
    };
    reader.readAsDataURL(file);
  }

  async function handleSaveEvent(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const computedSlug =
      slug.trim() ||
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "");

    await fetch("/api/admin/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: editingId || undefined,
        title,
        slug: computedSlug,
        category,
        language,
        status: eventStatus,
        isFeatured,
        isFanShow,
        posterUrl: posterUrl || null,
        synopsis,
        fanShowMeta: isFanShow
          ? {
              organizer: "Jai Cinema Vizag",
              eventTitle: title,
              theatre,
              city,
              dateLabel: dateLabel || "TBA",
              showtimeLabel: showtimeLabel || "TBA",
              format,
              externalBookingUrl: externalBookingUrl || undefined,
              availabilityLabel:
                eventStatus === "NOW_SHOWING" ? "Open" : eventStatus,
            }
          : undefined,
      }),
    });
    setSaving(false);
    resetForm();
    await loadAll();
  }

  async function handleDeleteEvent(id: string) {
    await fetch(`/api/admin/events?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    await loadAll();
  }

  async function handleCreateShowtime(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    await fetch("/api/admin/shows", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        eventId: showEventId,
        venueName: showVenue,
        venueCity: showCity,
        screenName: showScreen,
        format: showFormat,
        startTime: new Date(showStartTime).toISOString(),
        basePrice: Number(basePrice),
        vipPrice: Number(vipPrice),
        reclinerPrice: Number(reclinerPrice),
        rows: Number(rows),
        cols: Number(cols),
        aisleAfterCol: Number(aisleAfterCol),
        published: true,
      }),
    });
    setSaving(false);
    await loadAll();
  }

  async function handleDeleteShow(id: string) {
    await fetch(`/api/admin/shows?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    await loadAll();
  }

  const isOrganiser =
    session?.user?.role === "ADMIN" || session?.user?.role === "ORGANISER";

  if (status === "loading") {
    return (
      <div className="mx-auto max-w-[1360px] px-4 py-16 text-sm text-[#A3A3A3]">
        Verifying session...
      </div>
    );
  }

  if (!isOrganiser) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <div className="surface-card rounded-xl p-8">
          <Lock className="mx-auto h-8 w-8 text-[#00B86B]" />
          <h1 className="mt-4 text-xl font-semibold text-[#F5F5F5]">
            Administrator Access Required
          </h1>
          <p className="mt-2 text-sm text-[#A3A3A3]">
            Sign in with an administrator account to manage events, seating
            plans, and ticket scanning.
          </p>
          <Link
            href="/login"
            className="btn-primary mt-6 inline-block rounded-lg px-6 py-2.5 text-xs"
          >
            Sign In
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-10 sm:px-6">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-[#292929] pb-6">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-[#00B86B]">
            Jai Cinema Admin
          </p>
          <h1 className="mt-1 text-2xl font-semibold text-[#F5F5F5]">
            Operations &amp; Event Manager
          </h1>
        </div>

        <Link
          href="/admin/scanner"
          className="btn-primary inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-xs"
        >
          <QrCode className="h-4 w-4" />
          Open QR Scanner
        </Link>
      </div>

      {error && (
        <div className="mb-6 rounded-lg border border-red-900/60 bg-red-950/30 p-4 text-sm text-red-200">
          {error}
        </div>
      )}

      {stats && (
        <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="surface-card rounded-xl p-5">
            <div className="flex items-center justify-between text-xs text-[#A3A3A3]">
              <span>Net Revenue ({bookings.length} Bookings)</span>
              <IndianRupee className="h-4 w-4" />
            </div>
            <div className="mt-2 font-mono text-2xl font-semibold text-[#F5F5F5]">
              ₹{stats.netCollectedInr.toLocaleString("en-IN")}
            </div>
            <p className="mt-1 text-[11px] text-[#858D87]">
              Gross ₹{stats.totalRevenueInr.toLocaleString("en-IN")} &middot;
              Refunds ₹{stats.refundedAmountInr.toLocaleString("en-IN")}
            </p>
          </div>
          <div className="surface-card rounded-xl p-5">
            <div className="flex items-center justify-between text-xs text-[#A3A3A3]">
              <span>Tickets Issued</span>
              <Ticket className="h-4 w-4" />
            </div>
            <div className="mt-2 font-mono text-2xl font-semibold text-[#F5F5F5]">
              {stats.totalTicketsIssued}
            </div>
            <p className="mt-1 text-[11px] text-[#858D87]">
              {stats.premiumTicketsSold} First Class &middot;{" "}
              {stats.generalTicketsSold} Second Class
            </p>
          </div>
          <div className="surface-card rounded-xl p-5">
            <div className="flex items-center justify-between text-xs text-[#A3A3A3]">
              <span>Checked In / Remaining</span>
              <CheckCircle2 className="h-4 w-4 text-[#00B86B]" />
            </div>
            <div className="mt-2 font-mono text-2xl font-semibold text-[#00B86B]">
              {stats.ticketsCheckedIn} / {stats.remainingValidAdmissions}
            </div>
            <p className="mt-1 text-[11px] text-[#858D87]">
              WhatsApp Failures: {stats.whatsappDeliveryFailures}
            </p>
          </div>
          <div className="surface-card rounded-xl p-5">
            <div className="flex items-center justify-between text-xs text-[#A3A3A3]">
              <span>Rejected / Duplicate Scans</span>
              <ShieldAlert className="h-4 w-4 text-red-400" />
            </div>
            <div className="mt-2 font-mono text-2xl font-semibold text-[#F5F5F5]">
              {stats.blockedAttempts}
            </div>
            <p className="mt-1 text-[11px] text-[#858D87]">
              {stats.invalidQrAttempts} Invalid &middot;{" "}
              {stats.duplicateScanAttempts} Duplicate
            </p>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="mb-6 flex flex-wrap gap-2 border-b border-[#292929] pb-4">
        {(["EVENTS", "SHOWTIMES", "BOOKINGS", "FRAUD", "ARTWORK"] as const).map(
          (t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`rounded-lg px-4 py-2 text-xs font-medium ${
                tab === t
                  ? "bg-[#00B86B] text-[#090909]"
                  : "border border-[#292929] bg-[#171717] text-[#A3A3A3] hover:text-[#F5F5F5]"
              }`}
            >
              {t === "EVENTS"
                ? "Events & Movies"
                : t === "SHOWTIMES"
                ? "Showtimes & Seating"
                : t === "BOOKINGS"
                ? "Attendees & Bookings"
                : t === "FRAUD"
                ? "Fraud & Deliveries"
                : "Artwork Assets"}
            </button>
          )
        )}
      </div>

      {tab === "EVENTS" && (
        <div className="grid gap-8 lg:grid-cols-5">
          <form
            onSubmit={handleSaveEvent}
            className="surface-card space-y-4 rounded-xl p-6 lg:col-span-2"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#F5F5F5]">
                {editingId ? "Edit Event" : "Add Event / Movie"}
              </h2>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs text-[#A3A3A3] hover:text-[#F5F5F5]"
                >
                  Cancel
                </button>
              )}
            </div>

            <input
              type="text"
              required
              placeholder="Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg border border-[#292929] bg-[#111111] px-3 py-2 text-sm text-[#F5F5F5] focus:border-[#00B86B] focus:outline-none"
            />

            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Slug (auto)"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                className="rounded-lg border border-[#292929] bg-[#111111] px-3 py-2 text-xs text-[#F5F5F5] focus:border-[#00B86B] focus:outline-none"
              />
              <select
                value={eventStatus}
                onChange={(e) =>
                  setEventStatus(
                    e.target.value as "NOW_SHOWING" | "COMING_SOON" | "ARCHIVED"
                  )
                }
                className="rounded-lg border border-[#292929] bg-[#111111] px-3 py-2 text-xs text-[#F5F5F5] focus:border-[#00B86B] focus:outline-none"
              >
                <option value="NOW_SHOWING">Published (Now Showing)</option>
                <option value="COMING_SOON">Published (Coming Soon)</option>
                <option value="ARCHIVED">Unpublished</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Theatre"
                value={theatre}
                onChange={(e) => setTheatre(e.target.value)}
                className="rounded-lg border border-[#292929] bg-[#111111] px-3 py-2 text-xs text-[#F5F5F5]"
              />
              <input
                type="text"
                placeholder="City"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="rounded-lg border border-[#292929] bg-[#111111] px-3 py-2 text-xs text-[#F5F5F5]"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                placeholder="Date"
                value={dateLabel}
                onChange={(e) => setDateLabel(e.target.value)}
                className="rounded-lg border border-[#292929] bg-[#111111] px-3 py-2 text-xs text-[#F5F5F5]"
              />
              <input
                type="text"
                placeholder="Time"
                value={showtimeLabel}
                onChange={(e) => setShowtimeLabel(e.target.value)}
                className="rounded-lg border border-[#292929] bg-[#111111] px-3 py-2 text-xs text-[#F5F5F5]"
              />
              <input
                type="text"
                placeholder="Format"
                value={format}
                onChange={(e) => setFormat(e.target.value)}
                className="rounded-lg border border-[#292929] bg-[#111111] px-3 py-2 text-xs text-[#F5F5F5]"
              />
            </div>

            <input
              type="url"
              placeholder="External booking URL (optional)"
              value={externalBookingUrl}
              onChange={(e) => setExternalBookingUrl(e.target.value)}
              className="w-full rounded-lg border border-[#292929] bg-[#111111] px-3 py-2 text-xs text-[#F5F5F5]"
            />

            <div>
              <label className="block text-xs text-[#A3A3A3]">
                Upload Event Poster
              </label>
              <input
                type="file"
                accept="image/*"
                onChange={handlePosterUpload}
                className="mt-1.5 block w-full text-xs text-[#A3A3A3] file:mr-3 file:rounded file:border-0 file:bg-[#202020] file:px-3 file:py-1.5 file:text-xs file:text-[#F5F5F5]"
              />
            </div>

            <textarea
              rows={3}
              placeholder="Event synopsis"
              value={synopsis}
              onChange={(e) => setSynopsis(e.target.value)}
              className="w-full rounded-lg border border-[#292929] bg-[#111111] px-3 py-2 text-xs text-[#F5F5F5]"
            />

            <div className="flex items-center gap-5 text-xs text-[#F5F5F5]">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={isFanShow}
                  onChange={(e) => setIsFanShow(e.target.checked)}
                />
                Fan Show
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={isFeatured}
                  onChange={(e) => setIsFeatured(e.target.checked)}
                />
                Featured
              </label>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="btn-primary flex w-full items-center justify-center gap-2 rounded-lg py-2.5 text-xs"
            >
              <Plus className="h-4 w-4" />
              {saving ? "Saving..." : editingId ? "Update Event" : "Save Event"}
            </button>
          </form>

          <div className="surface-card rounded-xl p-6 lg:col-span-3">
            <h2 className="text-base font-semibold text-[#F5F5F5]">
              Events ({events.length})
            </h2>
            <div className="mt-4 space-y-3">
              {events.map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-center justify-between gap-4 rounded-lg border border-[#292929] bg-[#111111] p-3.5"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-[#F5F5F5]">
                        {ev.title}
                      </span>
                      {ev.isFeatured && (
                        <Star className="h-3.5 w-3.5 fill-[#00B86B] text-[#00B86B]" />
                      )}
                    </div>
                    <div className="text-xs text-[#A3A3A3]">
                      {ev.category} &middot; {ev.language} &middot;{" "}
                      <span className="text-[#00B86B]">{ev.status}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => startEdit(ev)}
                      className="rounded border border-[#292929] p-1.5 text-[#A3A3A3] hover:text-[#F5F5F5]"
                      title="Edit"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => handleDeleteEvent(ev.id)}
                      className="rounded border border-[#292929] p-1.5 text-[#A3A3A3] hover:text-red-400"
                      title="Delete"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === "SHOWTIMES" && (
        <div className="grid gap-8 lg:grid-cols-5">
          <form
            onSubmit={handleCreateShowtime}
            className="surface-card space-y-4 rounded-xl p-6 lg:col-span-2"
          >
            <h2 className="text-base font-semibold text-[#F5F5F5]">
              Configure Bookable Showtime &amp; Seat Layout
            </h2>

            <select
              value={showEventId}
              onChange={(e) => setShowEventId(e.target.value)}
              className="w-full rounded-lg border border-[#292929] bg-[#111111] px-3 py-2 text-xs text-[#F5F5F5]"
            >
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title}
                </option>
              ))}
            </select>

            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Theatre Name"
                value={showVenue}
                onChange={(e) => setShowVenue(e.target.value)}
                className="rounded-lg border border-[#292929] bg-[#111111] px-3 py-2 text-xs text-[#F5F5F5]"
              />
              <input
                type="text"
                placeholder="City"
                value={showCity}
                onChange={(e) => setShowCity(e.target.value)}
                className="rounded-lg border border-[#292929] bg-[#111111] px-3 py-2 text-xs text-[#F5F5F5]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Screen Name"
                value={showScreen}
                onChange={(e) => setShowScreen(e.target.value)}
                className="rounded-lg border border-[#292929] bg-[#111111] px-3 py-2 text-xs text-[#F5F5F5]"
              />
              <input
                type="text"
                placeholder="Format"
                value={showFormat}
                onChange={(e) => setShowFormat(e.target.value)}
                className="rounded-lg border border-[#292929] bg-[#111111] px-3 py-2 text-xs text-[#F5F5F5]"
              />
            </div>

            <input
              type="datetime-local"
              value={showStartTime}
              onChange={(e) => setShowStartTime(e.target.value)}
              className="w-full rounded-lg border border-[#292929] bg-[#111111] px-3 py-2 text-xs text-[#F5F5F5]"
            />

            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                placeholder="Standard ₹"
                value={basePrice}
                onChange={(e) => setBasePrice(e.target.value)}
                className="rounded-lg border border-[#292929] bg-[#111111] px-3 py-2 text-xs text-[#F5F5F5]"
              />
              <input
                type="number"
                placeholder="VIP ₹"
                value={vipPrice}
                onChange={(e) => setVipPrice(e.target.value)}
                className="rounded-lg border border-[#292929] bg-[#111111] px-3 py-2 text-xs text-[#F5F5F5]"
              />
              <input
                type="number"
                placeholder="Recliner ₹"
                value={reclinerPrice}
                onChange={(e) => setReclinerPrice(e.target.value)}
                className="rounded-lg border border-[#292929] bg-[#111111] px-3 py-2 text-xs text-[#F5F5F5]"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                placeholder="Rows"
                value={rows}
                onChange={(e) => setRows(e.target.value)}
                className="rounded-lg border border-[#292929] bg-[#111111] px-3 py-2 text-xs text-[#F5F5F5]"
              />
              <input
                type="number"
                placeholder="Cols"
                value={cols}
                onChange={(e) => setCols(e.target.value)}
                className="rounded-lg border border-[#292929] bg-[#111111] px-3 py-2 text-xs text-[#F5F5F5]"
              />
              <input
                type="number"
                placeholder="Aisle Col"
                value={aisleAfterCol}
                onChange={(e) => setAisleAfterCol(e.target.value)}
                className="rounded-lg border border-[#292929] bg-[#111111] px-3 py-2 text-xs text-[#F5F5F5]"
              />
            </div>

            <button
              type="submit"
              disabled={saving || !showEventId}
              className="btn-primary w-full rounded-lg py-2.5 text-xs"
            >
              {saving ? "Publishing..." : "Publish Showtime & Seat Map"}
            </button>
          </form>

          <div className="surface-card rounded-xl p-6 lg:col-span-3">
            <h2 className="text-base font-semibold text-[#F5F5F5]">
              Published Showtimes ({shows.length})
            </h2>
            {shows.length === 0 ? (
              <p className="mt-4 text-sm text-[#A3A3A3]">
                No bookable showtimes configured yet. Use the form on the left
                to publish a theatre seating plan and showtime.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {shows.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-4 rounded-lg border border-[#292929] bg-[#111111] p-3.5 text-xs"
                  >
                    <div>
                      <div className="font-medium text-[#F5F5F5]">
                        {s.venueName} &middot; {s.screenName} ({s.format})
                      </div>
                      <div className="mt-1 text-[#A3A3A3]">
                        {new Date(s.startTime).toLocaleString("en-IN")} &middot;{" "}
                        {s.seatMap.length} seats &middot; ₹{s.basePrice}+
                      </div>
                    </div>
                    <button
                      onClick={() => handleDeleteShow(s.id)}
                      className="rounded border border-[#292929] p-1.5 text-[#A3A3A3] hover:text-red-400"
                      title="Delete Showtime"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "BOOKINGS" && (() => {
        const q = attendeeQuery.trim().toLowerCase();
        const filteredTickets = tickets.filter((t) => {
          if (
            attendeeStatusFilter !== "ALL" &&
            t.status !== attendeeStatusFilter
          ) {
            return false;
          }
          if (!q) return true;
          const disp = formatTicketSeatDisplay(t.seatLabel, t.tier);
          return (
            t.holderName.toLowerCase().includes(q) ||
            t.bookingCode.toLowerCase().includes(q) ||
            t.ticketCode.toLowerCase().includes(q) ||
            t.seatLabel.toLowerCase().includes(q) ||
            disp.seatNumber.toLowerCase().includes(q) ||
            (t.purchaserName || "").toLowerCase().includes(q)
          );
        });

        async function handleCorrectNameSubmit(e: React.FormEvent) {
          e.preventDefault();
          if (!editingTicket) return;
          setSaving(true);
          setError(null);
          const res = await fetch(`/api/admin/tickets/${editingTicket.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              updatedName: correctionName,
              reason: correctionReason,
            }),
          });
          const data = await res.json();
          setSaving(false);
          if (!res.ok) {
            setError(data.error || "Could not update attendee name.");
            return;
          }
          setEditingTicket(null);
          setCorrectionName("");
          setCorrectionReason("");
          await loadAll();
        }

        return (
          <div className="space-y-6">
            <div className="surface-card rounded-xl p-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold text-[#F5F5F5]">
                    Attendee Manifest ({filteredTickets.length} / {tickets.length})
                  </h2>
                  <p className="mt-0.5 text-xs text-[#A3A3A3]">
                    Search by attendee name, booking ref, ticket ID, or seat.
                  </p>
                </div>
                <a
                  href={`/api/admin/bookings?format=csv&q=${encodeURIComponent(
                    attendeeQuery
                  )}&status=${attendeeStatusFilter}`}
                  className="btn-secondary rounded-lg px-4 py-2 text-xs"
                >
                  Export Attendee CSV
                </a>
              </div>

              <div className="mt-4 flex flex-wrap gap-3">
                <input
                  type="text"
                  value={attendeeQuery}
                  onChange={(e) => setAttendeeQuery(e.target.value)}
                  placeholder="Search attendee, booking ref, ticket ID, seat (e.g. M12)..."
                  className="min-w-[240px] flex-1 rounded-lg border border-[#292929] bg-[#111111] px-3.5 py-2 text-xs text-[#F5F5F5] placeholder-[#737373] focus:border-[#00B86B] focus:outline-none"
                />
                <select
                  value={attendeeStatusFilter}
                  onChange={(e) =>
                    setAttendeeStatusFilter(
                      e.target.value as "ALL" | "VALID" | "USED" | "CANCELLED"
                    )
                  }
                  className="rounded-lg border border-[#292929] bg-[#111111] px-3 py-2 text-xs text-[#F5F5F5]"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="VALID">Valid</option>
                  <option value="USED">Redeemed</option>
                  <option value="CANCELLED">Cancelled</option>
                </select>
              </div>

              {filteredTickets.length === 0 ? (
                <p className="mt-6 text-sm text-[#A3A3A3]">
                  No matching attendee passes found.
                </p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#292929] text-[#A3A3A3]">
                      <tr>
                        <th className="py-2 pr-3">ATTENDEE</th>
                        <th className="py-2 pr-3">SEAT / CLASS</th>
                        <th className="py-2 pr-3">TICKET ID</th>
                        <th className="py-2 pr-3">BOOKING REF</th>
                        <th className="py-2 pr-3">PURCHASER</th>
                        <th className="py-2 pr-3">STATUS</th>
                        <th className="py-2">ACTION</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#292929]">
                      {filteredTickets.map((t) => {
                        const disp = formatTicketSeatDisplay(t.seatLabel, t.tier);
                        return (
                          <tr key={t.id}>
                            <td className="py-2.5 pr-3 font-medium text-[#F5F5F5]">
                              {t.holderName}
                              {t.nameCorrections &&
                                t.nameCorrections.length > 0 && (
                                  <span className="ml-1.5 rounded bg-[#10271C] px-1.5 py-0.5 text-[10px] text-[#39C878]">
                                    Edited
                                  </span>
                                )}
                            </td>
                            <td className="py-2.5 pr-3 text-[#C5CBC8]">
                              <span className="font-mono font-semibold text-[#39C878]">
                                {disp.seatNumber}
                              </span>{" "}
                              &middot; {disp.seatClass}
                            </td>
                            <td className="py-2.5 pr-3 font-mono text-[#A3A3A3]">
                              {t.ticketCode}
                            </td>
                            <td className="py-2.5 pr-3 font-mono text-[#F5F5F5]">
                              {t.bookingCode}
                            </td>
                            <td className="py-2.5 pr-3 text-[#A3A3A3]">
                              <div>{t.purchaserName || t.holderName}</div>
                              <div className="font-mono text-[10px]">
                                {t.purchaserPhoneMasked || "••••"}
                              </div>
                            </td>
                            <td className="py-2.5 pr-3">
                              <span className="font-mono text-[#00B86B]">
                                {t.status}
                              </span>
                              {t.usedAt && (
                                <div className="text-[10px] text-[#A3A3A3]">
                                  {new Date(t.usedAt).toLocaleTimeString("en-IN")}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5">
                              <div className="flex flex-wrap gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingTicket(t);
                                    setCorrectionName(t.holderName);
                                    setCorrectionReason("");
                                  }}
                                  className="rounded border border-[#292929] px-2.5 py-1 text-[11px] text-[#F5F5F5] hover:border-[#39C878]"
                                >
                                  Correct Name
                                </button>
                                {t.status === "VALID" && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const res = await fetch(
                                        `/api/admin/tickets/${t.id}/revoke`,
                                        {
                                          method: "POST",
                                          headers: {
                                            "Content-Type": "application/json",
                                          },
                                          body: JSON.stringify({
                                            reason:
                                              "Admin security reissue from dashboard",
                                          }),
                                        }
                                      );
                                      if (res.ok) await loadAll();
                                    }}
                                    className="rounded border border-amber-800/60 px-2.5 py-1 text-[11px] text-amber-200 hover:border-amber-500"
                                  >
                                    Reissue QR
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {editingTicket && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 px-4">
                <form
                  onSubmit={handleCorrectNameSubmit}
                  className="surface-card w-full max-w-md space-y-4 rounded-xl p-6"
                >
                  <h3 className="text-base font-semibold text-[#F5F5F5]">
                    Attendee Name Correction
                  </h3>
                  <p className="text-xs text-[#A3A3A3]">
                    Ticket{" "}
                    <span className="font-mono text-[#F5F5F5]">
                      {editingTicket.ticketCode}
                    </span>{" "}
                    &middot; Current:{" "}
                    <strong className="text-[#F5F5F5]">
                      {editingTicket.holderName}
                    </strong>
                  </p>
                  {editingTicket.status === "USED" && (
                    <div className="rounded-lg border border-amber-800/50 bg-amber-950/40 p-2.5 text-xs text-amber-200">
                      This pass has already been redeemed. Document the
                      administrative review reason below.
                    </div>
                  )}
                  <div>
                    <label className="block text-xs text-[#A3A3A3]">
                      Updated Attendee Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={correctionName}
                      onChange={(e) => setCorrectionName(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#292929] bg-[#111111] px-3 py-2 text-sm text-[#F5F5F5]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#A3A3A3]">
                      Audit Reason (Required)
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Spelling correction requested by purchaser"
                      value={correctionReason}
                      onChange={(e) => setCorrectionReason(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#292929] bg-[#111111] px-3 py-2 text-sm text-[#F5F5F5]"
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setEditingTicket(null)}
                      className="btn-secondary rounded-lg px-4 py-2 text-xs"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className="btn-primary rounded-lg px-4 py-2 text-xs"
                    >
                      {saving ? "Saving..." : "Save Correction"}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        );
      })()}

      {tab === "FRAUD" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="surface-card rounded-xl p-6">
            <h2 className="text-base font-semibold text-[#F5F5F5]">
              Scan &amp; Fraud Audit Log ({stats?.recentScans.length || 0})
            </h2>
            <p className="mt-0.5 text-xs text-[#A3A3A3]">
              Immutable entry &amp; rejection trail across all gates.
            </p>
            {!stats || stats.recentScans.length === 0 ? (
              <p className="mt-4 text-sm text-[#A3A3A3]">
                No scan attempts recorded yet.
              </p>
            ) : (
              <div className="mt-4 space-y-2.5 text-xs">
                {stats.recentScans.map((s) => (
                  <div
                    key={s.id}
                    className="rounded-lg border border-[#292929] bg-[#111111] p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-[#F5F5F5]">
                        {s.ticketCode}
                      </span>
                      <span
                        className={`font-mono text-[10px] ${
                          s.result === "GENUINE"
                            ? "text-[#39C878]"
                            : "text-amber-300"
                        }`}
                      >
                        {s.result}
                      </span>
                    </div>
                    <p className="mt-1 text-[#A3A3A3]">{s.reason}</p>
                    <p className="mt-1 font-mono text-[10px] text-[#737373]">
                      {s.gateId || "Gate 1"} &middot;{" "}
                      {s.credentialType || "INDIVIDUAL"} &middot;{" "}
                      {new Date(s.createdAt).toLocaleString("en-IN")}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="surface-card rounded-xl p-6">
            <h2 className="text-base font-semibold text-[#F5F5F5]">
              WhatsApp Delivery Logs ({deliveries.length})
            </h2>
            <p className="mt-0.5 text-xs text-[#A3A3A3]">
              Provider dispatch status and retry diagnostics.
            </p>
            {deliveries.length === 0 ? (
              <p className="mt-4 text-sm text-[#A3A3A3]">
                No ticket delivery dispatches recorded yet.
              </p>
            ) : (
              <div className="mt-4 space-y-2.5 text-xs">
                {deliveries.map((d) => (
                  <div
                    key={d.id}
                    className="rounded-lg border border-[#292929] bg-[#111111] p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[#F5F5F5]">
                        {d.messageType} &middot; {d.provider}
                      </span>
                      <span
                        className={`font-mono text-[10px] ${
                          d.status === "SENT"
                            ? "text-[#39C878]"
                            : "text-amber-300"
                        }`}
                      >
                        {d.status}
                      </span>
                    </div>
                    {d.lastError && (
                      <p className="mt-1 text-red-300">{d.lastError}</p>
                    )}
                    <p className="mt-1 font-mono text-[10px] text-[#737373]">
                      Booking: {d.bookingId} &middot;{" "}
                      {new Date(d.updatedAt).toLocaleString("en-IN")}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "ARTWORK" && (
        <div className="surface-card rounded-xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[#F5F5F5]">
                Collectible Pass &amp; Event Artwork Configuration
              </h2>
              <p className="mt-0.5 text-xs text-[#A3A3A3]">
                Upload organizer-approved artwork assets. When absent, the
                original obsidian &amp; forest-green architectural fallback is
                used.
              </p>
            </div>
            <button
              type="button"
              disabled={artworkSaving}
              onClick={async () => {
                setArtworkSaving(true);
                const res = await fetch("/api/admin/artwork", {
                  method: "PUT",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    ticketFrontArtwork: artwork.ticketFrontArtwork,
                    ticketBackArtwork: artwork.ticketBackArtwork,
                    eventPoster: artwork.eventPoster,
                    eventWordmark: artwork.eventWordmark,
                    walletHeroImage: artwork.walletHeroImage,
                    organizerLogo: artwork.organizerLogo,
                  }),
                });
                setArtworkSaving(false);
                if (res.ok) {
                  const data = await res.json();
                  if (data.artwork) setArtwork(data.artwork);
                }
              }}
              className="btn-primary rounded-lg px-5 py-2 text-xs"
            >
              {artworkSaving ? "Saving..." : "Save Artwork Config"}
            </button>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(
              [
                ["ticketFrontArtwork", "Ticket Front Artwork (2:3)"],
                ["ticketBackArtwork", "Ticket Back Background"],
                ["eventPoster", "Event Poster"],
                ["eventWordmark", "Event Wordmark"],
                ["walletHeroImage", "Google Wallet Hero (HTTPS URL or Upload)"],
                ["organizerLogo", "Organizer Logo"],
              ] as const
            ).map(([field, label]) => (
              <div
                key={field}
                className="rounded-lg border border-[#292929] bg-[#111111] p-4"
              >
                <label className="block text-xs font-medium text-[#F5F5F5]">
                  {label}
                </label>
                <input
                  type="text"
                  placeholder="Paste HTTPS URL or upload file below"
                  value={artwork[field] || ""}
                  onChange={(e) =>
                    setArtwork((prev) => ({
                      ...prev,
                      [field]: e.target.value || null,
                    }))
                  }
                  className="mt-2 w-full rounded border border-[#292929] bg-[#171717] px-2.5 py-1.5 text-xs text-[#F5F5F5]"
                />
                <div className="mt-2 flex items-center justify-between gap-2">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => {
                        if (typeof reader.result === "string") {
                          setArtwork((prev) => ({
                            ...prev,
                            [field]: reader.result as string,
                          }));
                        }
                      };
                      reader.readAsDataURL(file);
                    }}
                    className="text-[11px] text-[#A3A3A3]"
                  />
                  {artwork[field] && (
                    <button
                      type="button"
                      onClick={() =>
                        setArtwork((prev) => ({ ...prev, [field]: null }))
                      }
                      className="text-[11px] text-red-400 hover:underline"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
