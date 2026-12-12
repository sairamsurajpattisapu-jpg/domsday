import { prisma } from "@/lib/prisma";
import {
  generateSreeLeelaMahalSeatMap,
  getSeatPrice,
  type SeatDefinition,
} from "@/lib/seat-map";
import {
  generateBookingCode,
  generateNonce,
  generateOpaqueAdmissionToken,
  generateTicketCode,
  signTicketPayload,
} from "@/lib/ticket-crypto";
import { normalizeAttendeeName } from "@/lib/attendee-validation";
import {
  acquireSeatLocks,
  releaseSeatLocks,
  SEAT_LOCK_TTL_SECONDS,
} from "@/lib/redis";
import { sendWhatsAppTicketPackage } from "@/lib/whatsapp";
import { BRAND_CONFIG } from "@/config/brand";

export interface FanShowMetadata {
  organizer: string;
  eventTitle: string;
  theatre: string;
  city: string;
  dateLabel: string;
  showtimeLabel: string;
  format: string;
  arrivalTime?: string;
  activities?: string[];
  ticketPriceLabel?: string;
  availabilityLabel: string;
  externalBookingUrl?: string;
}

export interface CatalogEvent {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  category: string;
  language: string;
  durationMin: number | null;
  rating: string | null;
  releaseDate: string | null;
  status: "NOW_SHOWING" | "COMING_SOON" | "ARCHIVED";
  isFeatured: boolean;
  isFanShow?: boolean;
  fanShowMeta?: FanShowMetadata;
  posterUrl: string | null;
  bannerUrl: string | null;
  trailerUrl: string | null;
  synopsis: string;
  cast: { name: string; role: string }[];
  tags: string[];
}

export interface CatalogPromotion {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  code: string | null;
  discountPct: number;
  bannerUrl: string;
  active: boolean;
  validUntil: string | null;
}

export interface CatalogShow {
  id: string;
  eventId: string;
  screenId: string;
  venueName: string;
  venueCity: string;
  screenName: string;
  format: string;
  startTime: string;
  basePrice: number;
  vipPrice: number;
  reclinerPrice: number;
  firstClassPrice?: number;
  secondClassPrice?: number;
  published: boolean;
  isDemoInventory?: boolean;
  blockedSeats?: string[];
  unallocatedSeats?: string[];
  seatMap: SeatDefinition[];
}

export interface ArtworkConfig {
  ticketFrontArtwork: string | null;
  ticketBackArtwork: string | null;
  eventPoster: string | null;
  eventWordmark: string | null;
  walletHeroImage: string | null;
  organizerLogo: string | null;
  updatedAt: string | null;
}

export interface TicketNameCorrection {
  previousName: string;
  updatedName: string;
  adminUserId: string;
  reason: string;
  createdAt: string;
}

export interface RuntimeLock {
  id: string;
  showId: string;
  userId: string | null;
  sessionId: string;
  seats: { label: string; tier: string; price: number }[];
  purchaserName?: string;
  purchaserPhone?: string;
  purchaserEmail?: string;
  attendeesBySeat?: Record<string, string>;
  totalAmount: number;
  convenienceFee: number;
  taxAmount: number;
  grandTotal: number;
  expiresAt: string;
  status: "ACTIVE" | "CONVERTED" | "RELEASED" | "EXPIRED";
}

export interface RuntimeTicket {
  id: string;
  ticketCode: string;
  serialNumber?: number;
  bookingId: string;
  bookingCode: string;
  showId: string;
  userId: string;
  holderName: string;
  eventTitle: string;
  venueName: string;
  screenName: string;
  showTime: string;
  seatLabel: string;
  tier: string;
  price: number;
  qrPayload: string;
  qrSignature: string;
  admissionTokenHash?: string;
  nonce: string;
  status: "VALID" | "USED" | "CANCELLED" | "REVOKED";
  isTestTicket?: boolean;
  usedAt: string | null;
  usedGate?: string | null;
  scannedBy: string | null;
  nameCorrections?: TicketNameCorrection[];
  createdAt: string;
}

export interface RuntimeGroupPass {
  id: string;
  bookingId: string;
  bookingCode: string;
  showId: string;
  qrPayload: string;
  tokenHash: string;
  isTestTicket?: boolean;
  revokedAt?: string | null;
  revokedReason?: string | null;
  createdAt: string;
}

export interface RuntimeConsentRecord {
  bookingId: string;
  userId: string;
  termsVersion: string;
  privacyVersion: string;
  propertyDamageAck: boolean;
  marketingOptIn: boolean;
  ipAddress?: string | null;
  acceptedAt: string;
}

export interface RuntimeMessageDelivery {
  id: string;
  bookingId: string;
  provider: "WHATSAPP_CLOUD" | "EMAIL" | "SMS";
  messageType: "OTP" | "TICKET_PACKAGE" | "RESEND";
  recipient: string;
  providerMessageId: string | null;
  status: "QUEUED" | "SENT" | "FAILED";
  retryCount: number;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RuntimeBooking {
  id: string;
  bookingCode: string;
  userId: string;
  showId: string;
  lockId: string;
  purchaserName?: string;
  purchaserPhone?: string;
  purchaserEmail?: string;
  razorpayOrderId: string;
  razorpayPaymentId: string | null;
  amount: number;
  currency: string;
  status: "PENDING" | "PAID" | "FAILED" | "REFUNDED";
  createdAt: string;
}

export interface RuntimeScanLog {
  id: string;
  ticketId: string | null;
  bookingId?: string | null;
  ticketCode: string;
  credentialType?: "GROUP" | "INDIVIDUAL" | "CODE";
  gateId?: string | null;
  action?: string | null;
  scannerUserId: string | null;
  result:
    | "GENUINE"
    | "ALREADY_USED"
    | "FAKE_SIGNATURE"
    | "NOT_FOUND"
    | "REVOKED"
    | "WRONG_SHOW";
  reason: string;
  createdAt: string;
}

/**
 * Single authoritative event data source.
 * No fabricated movies, theatres, ticket prices, seating capacity, or showtimes are seeded.
 * Administrators configure and publish bookable showtimes and seating layouts via /admin.
 */
const isDevBookingEnabled = process.env.NODE_ENV !== "production";

const INITIAL_EVENTS: CatalogEvent[] = [
  {
    id: "evt_doomsday",
    slug: "avengers-doomsday",
    title: "Avengers: Doomsday",
    subtitle: "Vizag Fan Show · Organized by JAI CINEMA VIZAG",
    category: "Fan Show",
    language: "Telugu",
    durationMin: null,
    rating: null,
    releaseDate: "2026-12-20T18:00:00+05:30",
    status: isDevBookingEnabled ? "NOW_SHOWING" : "COMING_SOON",
    isFeatured: true,
    isFanShow: true,
    fanShowMeta: {
      organizer: "JAI CINEMA VIZAG",
      eventTitle: "Vizag Fan Show",
      theatre: "Sree Leelamahal",
      city: "Visakhapatnam, Andhra Pradesh",
      dateLabel: "20 December 2026",
      showtimeLabel: "06:00 PM IST",
      format: "2D",
      availabilityLabel: isDevBookingEnabled
        ? "Development Booking Open (Test Inventory)"
        : "Booking opens soon",
    },
    posterUrl: null,
    bannerUrl: null,
    trailerUrl: null,
    synopsis:
      "Vizag Fan Show screening of Avengers: Doomsday (Telugu · 2D) organized by JAI CINEMA VIZAG at Sree Leelamahal, Visakhapatnam on Sunday, 20 December 2026 at 06:00 PM IST.",
    cast: [],
    tags: [
      "Telugu",
      "2D",
      "Sree Leelamahal",
      "Visakhapatnam, Andhra Pradesh",
      "20 December 2026 · 06:00 PM IST",
    ],
  },
];

const DEV_DEMO_SHOWS: CatalogShow[] = isDevBookingEnabled
  ? [
      {
        id: "show_dev_doomsday_leelamahal",
        eventId: "evt_doomsday",
        screenId: "scr_dev_leelamahal",
        venueName: "Sree Leela Mahal 4K Dolby Atmos",
        venueCity: "Visakhapatnam, Andhra Pradesh",
        screenName: "Main Auditorium [DEV STAGING]",
        format: "Telugu · 2D",
        startTime: "2026-12-20T18:00:00+05:30",
        basePrice: 100,
        vipPrice: 145,
        reclinerPrice: 145,
        firstClassPrice: 145,
        secondClassPrice: 100,
        published: true,
        isDemoInventory: true,
        blockedSeats: [],
        unallocatedSeats: [],
        seatMap: generateSreeLeelaMahalSeatMap(),
      },
    ]
  : [];

interface RuntimeState {
  events: CatalogEvent[];
  promotions: CatalogPromotion[];
  shows: CatalogShow[];
  locks: Map<string, RuntimeLock>;
  bookings: Map<string, RuntimeBooking>;
  tickets: Map<string, RuntimeTicket>;
  ticketsByTokenHash: Map<string, string>;
  groupPasses: Map<string, RuntimeGroupPass>; // keyed by bookingId
  groupPassByTokenHash: Map<string, string>; // tokenHash -> bookingId
  consentsByBooking: Map<string, RuntimeConsentRecord>;
  deliveries: RuntimeMessageDelivery[];
  scanIdempotency: Set<string>;
  scanLogs: RuntimeScanLog[];
  soldSeatsByShow: Map<string, Set<string>>;
  artworkConfig: ArtworkConfig;
}

const RUNTIME_SCHEMA_VERSION = "v5_dual_pass_whatsapp_antifraud";

const globalForStore = globalThis as unknown as {
  __doomsdayRuntimeState?: RuntimeState;
  __doomsdayRuntimeStateVersion?: string;
};

function getRuntimeState(): RuntimeState {
  if (
    !globalForStore.__doomsdayRuntimeState ||
    globalForStore.__doomsdayRuntimeStateVersion !== RUNTIME_SCHEMA_VERSION
  ) {
    const prev = globalForStore.__doomsdayRuntimeState;
    const soldSeatsByShow = prev?.soldSeatsByShow ?? new Map<string, Set<string>>();
    if (isDevBookingEnabled && !soldSeatsByShow.has("show_dev_doomsday_leelamahal")) {
      soldSeatsByShow.set(
        "show_dev_doomsday_leelamahal",
        new Set(["FC-A-01", "FC-A-02"])
      );
    }

    globalForStore.__doomsdayRuntimeState = {
      events: [...INITIAL_EVENTS],
      promotions: [],
      shows: [...DEV_DEMO_SHOWS],
      locks: prev?.locks ?? new Map(),
      bookings: prev?.bookings ?? new Map(),
      tickets: prev?.tickets ?? new Map(),
      ticketsByTokenHash: prev?.ticketsByTokenHash ?? new Map(),
      groupPasses: prev?.groupPasses ?? new Map(),
      groupPassByTokenHash: prev?.groupPassByTokenHash ?? new Map(),
      consentsByBooking: prev?.consentsByBooking ?? new Map(),
      deliveries: prev?.deliveries ?? [],
      scanIdempotency: prev?.scanIdempotency ?? new Set(),
      scanLogs: prev?.scanLogs ?? [],
      soldSeatsByShow,
      artworkConfig: prev?.artworkConfig ?? {
        ticketFrontArtwork: null,
        ticketBackArtwork: null,
        eventPoster: null,
        eventWordmark: null,
        walletHeroImage: null,
        organizerLogo: null,
        updatedAt: null,
      },
    };
    globalForStore.__doomsdayRuntimeStateVersion = RUNTIME_SCHEMA_VERSION;
  }
  return globalForStore.__doomsdayRuntimeState;
}

export async function listEvents(filters?: {
  status?: string;
  language?: string;
  category?: string;
  venue?: string;
  date?: string;
  q?: string;
  fanShowsOnly?: boolean;
  includeArchived?: boolean;
}): Promise<CatalogEvent[]> {
  const state = getRuntimeState();
  let items = state.events;

  try {
    const dbEvents = await prisma.event.findMany({
      orderBy: [{ isFeatured: "desc" }, { releaseDate: "asc" }],
    });
    if (dbEvents.length > 0) {
      items = dbEvents.map((e) => ({
        id: e.id,
        slug: e.slug,
        title: e.title,
        subtitle: e.subtitle,
        category: e.category,
        language: e.language,
        durationMin: e.durationMin,
        rating: e.rating,
        releaseDate: e.releaseDate.toISOString(),
        status: e.status,
        isFeatured: e.isFeatured,
        posterUrl: e.posterUrl,
        bannerUrl: e.bannerUrl,
        trailerUrl: e.trailerUrl,
        synopsis: e.synopsis,
        cast: Array.isArray(e.castJson)
          ? (e.castJson as { name: string; role: string }[])
          : [],
        tags: e.tags,
      }));
    }
  } catch {
    // Fallback to in-memory store when DB is not connected
  }

  if (!filters?.includeArchived) {
    items = items.filter((e) => e.status !== "ARCHIVED");
  }
  if (filters?.fanShowsOnly) {
    items = items.filter((e) => e.isFanShow);
  }
  if (filters?.status) {
    items = items.filter((e) => e.status === filters.status);
  }
  if (filters?.language && filters.language !== "ALL") {
    items = items.filter(
      (e) => e.language.toLowerCase() === filters.language!.toLowerCase()
    );
  }
  if (filters?.category && filters.category !== "ALL") {
    items = items.filter((e) =>
      e.category.toLowerCase().includes(filters.category!.toLowerCase())
    );
  }
  if (filters?.q) {
    const q = filters.q.toLowerCase();
    items = items.filter(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        e.synopsis.toLowerCase().includes(q) ||
        e.tags.some((t) => t.toLowerCase().includes(q)) ||
        (e.fanShowMeta?.theatre.toLowerCase().includes(q) ?? false)
    );
  }
  if (filters?.venue && filters.venue !== "ALL") {
    const matchingEventIds = new Set(
      state.shows
        .filter(
          (s) =>
            s.published &&
            (s.venueName.toLowerCase().includes(filters.venue!.toLowerCase()) ||
              s.venueCity.toLowerCase().includes(filters.venue!.toLowerCase()))
        )
        .map((s) => s.eventId)
    );
    items = items.filter(
      (e) =>
        matchingEventIds.has(e.id) ||
        (e.fanShowMeta?.city
          .toLowerCase()
          .includes(filters.venue!.toLowerCase()) ??
          false)
    );
  }
  if (filters?.date) {
    const matchingEventIds = new Set(
      state.shows
        .filter((s) => s.published && s.startTime.startsWith(filters.date!))
        .map((s) => s.eventId)
    );
    items = items.filter((e) => matchingEventIds.has(e.id));
  }

  return items;
}

export async function getEventBySlug(slug: string): Promise<{
  event: CatalogEvent | null;
  shows: CatalogShow[];
}> {
  const events = await listEvents({ includeArchived: false });
  const event = events.find((e) => e.slug === slug) ?? null;
  if (!event) return { event: null, shows: [] };

  const state = getRuntimeState();
  const shows = state.shows.filter((s) => s.eventId === event.id && s.published);
  return { event, shows };
}

export async function upsertAdminEvent(input: CatalogEvent): Promise<CatalogEvent> {
  const state = getRuntimeState();
  if (input.isFeatured) {
    for (const ev of state.events) {
      ev.isFeatured = false;
    }
  }
  const idx = state.events.findIndex((e) => e.id === input.id);
  if (idx >= 0) {
    state.events[idx] = input;
  } else {
    state.events.unshift(input);
  }
  return input;
}

export async function deleteAdminEvent(id: string): Promise<boolean> {
  const state = getRuntimeState();
  const before = state.events.length;
  state.events = state.events.filter((e) => e.id !== id);
  return state.events.length < before;
}

export async function listAllShows(publishedOnly = true): Promise<CatalogShow[]> {
  const state = getRuntimeState();
  return publishedOnly
    ? state.shows.filter((s) => s.published)
    : [...state.shows];
}

export async function upsertAdminShow(show: CatalogShow): Promise<CatalogShow> {
  const state = getRuntimeState();
  const idx = state.shows.findIndex((s) => s.id === show.id);
  if (idx >= 0) {
    state.shows[idx] = show;
  } else {
    state.shows.push(show);
  }
  return show;
}

export async function deleteAdminShow(id: string): Promise<boolean> {
  const state = getRuntimeState();
  const before = state.shows.length;
  state.shows = state.shows.filter((s) => s.id !== id);
  return state.shows.length < before;
}

export async function listPromotions(): Promise<CatalogPromotion[]> {
  const state = getRuntimeState();
  return state.promotions.filter((p) => p.active);
}

export async function getShowWithSeats(showId: string): Promise<{
  show: CatalogShow | null;
  event: CatalogEvent | null;
  soldSeats: string[];
  lockedSeats: string[];
  blockedSeats: string[];
  unallocatedSeats: string[];
}> {
  const state = getRuntimeState();
  const show = state.shows.find((s) => s.id === showId && s.published) ?? null;
  if (!show) {
    return {
      show: null,
      event: null,
      soldSeats: [],
      lockedSeats: [],
      blockedSeats: [],
      unallocatedSeats: [],
    };
  }
  const event = state.events.find((e) => e.id === show.eventId) ?? null;
  const soldSeats = Array.from(state.soldSeatsByShow.get(showId) ?? []);

  const now = Date.now();
  const lockedSet = new Set<string>();
  for (const lock of state.locks.values()) {
    if (lock.showId === showId && lock.status === "ACTIVE") {
      if (new Date(lock.expiresAt).getTime() <= now) {
        lock.status = "EXPIRED";
        await releaseSeatLocks(
          showId,
          lock.seats.map((s) => s.label),
          lock.sessionId
        );
      } else {
        for (const s of lock.seats) lockedSet.add(s.label);
      }
    }
  }

  return {
    show,
    event,
    soldSeats,
    lockedSeats: Array.from(lockedSet),
    blockedSeats: show.blockedSeats ?? [],
    unallocatedSeats: show.unallocatedSeats ?? [],
  };
}

export async function createSeatLock(params: {
  showId: string;
  seatLabels: string[];
  sessionId: string;
  userId: string | null;
}): Promise<{ ok: boolean; lock?: RuntimeLock; error?: string }> {
  const { showId, seatLabels, sessionId, userId } = params;
  if (seatLabels.length === 0 || seatLabels.length > 6) {
    return { ok: false, error: "Select between 1 and 6 seats." };
  }

  const state = getRuntimeState();
  const show = state.shows.find((s) => s.id === showId && s.published);
  if (!show) return { ok: false, error: "Show not found or not published." };

  const sold = state.soldSeatsByShow.get(showId) ?? new Set<string>();
  const blocked = new Set(show.blockedSeats ?? []);
  const unallocated = new Set(show.unallocatedSeats ?? []);
  for (const label of seatLabels) {
    if (sold.has(label)) {
      return { ok: false, error: `Seat ${label} is already sold.` };
    }
    if (blocked.has(label) || unallocated.has(label)) {
      return { ok: false, error: `Seat ${label} is not available for purchase.` };
    }
    const def = show.seatMap.find((s) => s.label === label);
    if (!def || def.tier === "UNAVAILABLE") {
      return { ok: false, error: `Seat ${label} is unavailable.` };
    }
  }

  const lockRes = await acquireSeatLocks(
    showId,
    seatLabels,
    sessionId,
    SEAT_LOCK_TTL_SECONDS
  );
  if (!lockRes.ok) {
    return {
      ok: false,
      error: `This seat was just reserved by another customer. Please select another seat. (${lockRes.conflictSeat})`,
    };
  }

  const seats = seatLabels.map((label) => {
    const def = show.seatMap.find((s) => s.label === label)!;
    const price = getSeatPrice(def.tier, {
      firstClassPrice: show.firstClassPrice,
      secondClassPrice: show.secondClassPrice,
      basePrice: show.basePrice,
      vipPrice: show.vipPrice,
      reclinerPrice: show.reclinerPrice,
    });
    return { label, tier: def.tier, price };
  });

  const subtotal = seats.reduce((acc, s) => acc + s.price, 0);
  const convenienceFee = Math.round(subtotal * 0.05);
  const taxAmount = Math.round(convenienceFee * 0.18);
  const grandTotal = subtotal + convenienceFee + taxAmount;

  const lock: RuntimeLock = {
    id: `lock_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    showId,
    userId,
    sessionId,
    seats,
    totalAmount: subtotal,
    convenienceFee,
    taxAmount,
    grandTotal,
    expiresAt: new Date(Date.now() + SEAT_LOCK_TTL_SECONDS * 1000).toISOString(),
    status: "ACTIVE",
  };

  state.locks.set(lock.id, lock);
  return { ok: true, lock };
}

export async function getLockById(lockId: string): Promise<RuntimeLock | null> {
  const state = getRuntimeState();
  const lock = state.locks.get(lockId) ?? null;
  if (!lock) return null;

  if (
    lock.status === "ACTIVE" &&
    new Date(lock.expiresAt).getTime() <= Date.now()
  ) {
    lock.status = "EXPIRED";
    await releaseSeatLocks(
      lock.showId,
      lock.seats.map((s) => s.label),
      lock.sessionId
    );
  }
  return lock;
}

export async function releaseLockById(lockId: string): Promise<void> {
  const state = getRuntimeState();
  const lock = state.locks.get(lockId);
  if (!lock || lock.status !== "ACTIVE") return;
  lock.status = "RELEASED";
  await releaseSeatLocks(
    lock.showId,
    lock.seats.map((s) => s.label),
    lock.sessionId
  );
}

export async function saveLockAttendees(params: {
  lockId: string;
  purchaserName: string;
  purchaserPhone: string;
  purchaserEmail?: string;
  attendees: { seatLabel: string; attendeeName: string }[];
}): Promise<{ ok: boolean; lock?: RuntimeLock; error?: string }> {
  const lock = await getLockById(params.lockId);
  if (!lock || lock.status !== "ACTIVE") {
    return { ok: false, error: "Seat reservation expired or not found." };
  }

  const expectedSeats = new Set(lock.seats.map((s) => s.label));
  if (params.attendees.length !== expectedSeats.size) {
    return {
      ok: false,
      error: `Expected exactly ${expectedSeats.size} attendee record(s) for reserved seats.`,
    };
  }

  const bySeat: Record<string, string> = {};
  for (const item of params.attendees) {
    if (!expectedSeats.has(item.seatLabel)) {
      return {
        ok: false,
        error: `Seat ${item.seatLabel} is not part of this reservation.`,
      };
    }
    if (bySeat[item.seatLabel]) {
      return {
        ok: false,
        error: `Duplicate attendee entry for seat ${item.seatLabel}.`,
      };
    }
    const normalized = normalizeAttendeeName(item.attendeeName);
    if (!normalized) {
      return {
        ok: false,
        error: `Attendee name is required for seat ${item.seatLabel}.`,
      };
    }
    bySeat[item.seatLabel] = normalized;
  }

  lock.purchaserName = normalizeAttendeeName(params.purchaserName);
  lock.purchaserPhone = params.purchaserPhone.trim();
  lock.purchaserEmail = params.purchaserEmail?.trim() || undefined;
  lock.attendeesBySeat = bySeat;

  return { ok: true, lock };
}

export async function createOrGetPendingBooking(params: {
  lockId: string;
  userId: string;
  razorpayOrderId: string;
}): Promise<RuntimeBooking | null> {
  const state = getRuntimeState();
  const lock = await getLockById(params.lockId);
  if (!lock || lock.status !== "ACTIVE") return null;

  const existing = Array.from(state.bookings.values()).find(
    (b) => b.lockId === params.lockId
  );
  if (existing) {
    existing.purchaserName = lock.purchaserName ?? existing.purchaserName;
    existing.purchaserPhone = lock.purchaserPhone ?? existing.purchaserPhone;
    existing.purchaserEmail = lock.purchaserEmail ?? existing.purchaserEmail;
    return existing;
  }

  const booking: RuntimeBooking = {
    id: `bkg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    bookingCode: generateBookingCode(),
    userId: params.userId,
    showId: lock.showId,
    lockId: lock.id,
    purchaserName: lock.purchaserName,
    purchaserPhone: lock.purchaserPhone,
    purchaserEmail: lock.purchaserEmail,
    razorpayOrderId: params.razorpayOrderId,
    razorpayPaymentId: null,
    amount: lock.grandTotal,
    currency: "INR",
    status: "PENDING",
    createdAt: new Date().toISOString(),
  };

  state.bookings.set(booking.id, booking);
  return booking;
}

export async function confirmBookingAndIssueTickets(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  holderName: string;
}): Promise<{
  ok: boolean;
  booking?: RuntimeBooking;
  tickets?: RuntimeTicket[];
  groupPass?: RuntimeGroupPass | null;
  error?: string;
}> {
  const state = getRuntimeState();
  const booking = Array.from(state.bookings.values()).find(
    (b) => b.razorpayOrderId === params.razorpayOrderId
  );
  if (!booking) return { ok: false, error: "Booking order not found." };

  if (booking.status === "PAID") {
    const existingTickets = Array.from(state.tickets.values()).filter(
      (t) => t.bookingId === booking.id
    );
    const existingGroupPass = state.groupPasses.get(booking.id) ?? null;
    return {
      ok: true,
      booking,
      tickets: existingTickets,
      groupPass: existingGroupPass,
    };
  }

  const lock = state.locks.get(booking.lockId);
  if (!lock) return { ok: false, error: "Seat lock not found." };

  const show = state.shows.find((s) => s.id === booking.showId);
  const event = show
    ? state.events.find((e) => e.id === show.eventId)
    : undefined;

  if (!show || !event) {
    return { ok: false, error: "Show or event metadata missing." };
  }

  let sold = state.soldSeatsByShow.get(show.id);
  if (!sold) {
    sold = new Set<string>();
    state.soldSeatsByShow.set(show.id, sold);
  }
  for (const s of lock.seats) {
    if (sold.has(s.label)) {
      return { ok: false, error: `Seat ${s.label} was already sold.` };
    }
  }
  for (const s of lock.seats) {
    sold.add(s.label);
  }

  lock.status = "CONVERTED";
  booking.status = "PAID";
  booking.razorpayPaymentId = params.razorpayPaymentId;
  booking.purchaserName = lock.purchaserName ?? booking.purchaserName;
  booking.purchaserPhone = lock.purchaserPhone ?? booking.purchaserPhone;
  booking.purchaserEmail = lock.purchaserEmail ?? booking.purchaserEmail;

  const existingShowTicketCount = Array.from(state.tickets.values()).filter(
    (t) => t.showId === show.id
  ).length;

  const issuedTickets: RuntimeTicket[] = [];
  const envType = show.isDemoInventory ? "dev" : "prod";
  for (let i = 0; i < lock.seats.length; i++) {
    const seat = lock.seats[i];
    const tid = `tkt_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 7)}`;
    const ticketCode = generateTicketCode();
    const nonce = generateNonce();
    const { token, tokenHash, signature } = generateOpaqueAdmissionToken(
      envType,
      "INDIVIDUAL"
    );

    // Keep legacy signTicketPayload available if ever needed, but primary QR uses compact opaque JC2 token
    const seatAttendeeName =
      lock.attendeesBySeat?.[seat.label] ||
      booking.purchaserName ||
      params.holderName;

    const ticket: RuntimeTicket = {
      id: tid,
      ticketCode,
      serialNumber: existingShowTicketCount + i + 1,
      bookingId: booking.id,
      bookingCode: booking.bookingCode,
      showId: show.id,
      userId: booking.userId,
      holderName: normalizeAttendeeName(seatAttendeeName),
      eventTitle: event.title,
      venueName: show.venueName,
      screenName: show.screenName,
      showTime: show.startTime,
      seatLabel: seat.label,
      tier: seat.tier,
      price: seat.price,
      qrPayload: token,
      qrSignature: signature,
      admissionTokenHash: tokenHash,
      nonce,
      status: "VALID",
      isTestTicket: Boolean(show.isDemoInventory),
      usedAt: null,
      usedGate: null,
      scannedBy: null,
      nameCorrections: [],
      createdAt: new Date().toISOString(),
    };

    state.tickets.set(ticket.id, ticket);
    state.ticketsByTokenHash.set(tokenHash, ticket.id);
    issuedTickets.push(ticket);
  }

  // Dual-Pass Engine: Issue 1 Group QR Pass referencing the exact same N underlying tickets
  const groupCred = generateOpaqueAdmissionToken(envType, "GROUP");
  const groupPass: RuntimeGroupPass = {
    id: `grp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    bookingId: booking.id,
    bookingCode: booking.bookingCode,
    showId: show.id,
    qrPayload: groupCred.token,
    tokenHash: groupCred.tokenHash,
    isTestTicket: Boolean(show.isDemoInventory),
    revokedAt: null,
    revokedReason: null,
    createdAt: new Date().toISOString(),
  };
  state.groupPasses.set(booking.id, groupPass);
  state.groupPassByTokenHash.set(groupCred.tokenHash, booking.id);

  // Keep signTicketPayload imported cleanly if used elsewhere
  void signTicketPayload;

  await releaseSeatLocks(
    show.id,
    lock.seats.map((s) => s.label),
    lock.sessionId
  );

  // Trigger idempotent WhatsApp delivery (never invalidates paid booking if unconfigured/failed)
  void dispatchBookingWhatsAppNotification(booking.id, "TICKET_PACKAGE");

  return { ok: true, booking, tickets: issuedTickets, groupPass };
}

export async function getBookingWithTickets(bookingId: string): Promise<{
  booking: RuntimeBooking | null;
  tickets: RuntimeTicket[];
  groupPass: RuntimeGroupPass | null;
  deliveries: RuntimeMessageDelivery[];
  show: CatalogShow | null;
  event: CatalogEvent | null;
}> {
  const state = getRuntimeState();
  const booking = state.bookings.get(bookingId) ?? null;
  if (!booking) {
    return {
      booking: null,
      tickets: [],
      groupPass: null,
      deliveries: [],
      show: null,
      event: null,
    };
  }
  const tickets = Array.from(state.tickets.values()).filter(
    (t) => t.bookingId === bookingId
  );
  const groupPass = state.groupPasses.get(bookingId) ?? null;
  const deliveries = state.deliveries.filter((d) => d.bookingId === bookingId);
  const show = state.shows.find((s) => s.id === booking.showId) ?? null;
  const event = show
    ? state.events.find((e) => e.id === show.eventId) ?? null
    : null;

  return { booking, tickets, groupPass, deliveries, show, event };
}

export async function getUserTickets(userId: string): Promise<RuntimeTicket[]> {
  const state = getRuntimeState();
  return Array.from(state.tickets.values())
    .filter((t) => t.userId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getTicketById(id: string): Promise<RuntimeTicket | null> {
  const state = getRuntimeState();
  return state.tickets.get(id) ?? null;
}

export async function findTicketByCodeOrId(
  query: string
): Promise<RuntimeTicket | null> {
  const state = getRuntimeState();
  const byId = state.tickets.get(query);
  if (byId) return byId;
  return (
    Array.from(state.tickets.values()).find(
      (t) => t.ticketCode.toUpperCase() === query.trim().toUpperCase()
    ) ?? null
  );
}

export async function markTicketUsed(
  ticketId: string,
  scannerUserId: string
): Promise<RuntimeTicket | null> {
  const state = getRuntimeState();
  const ticket = state.tickets.get(ticketId);
  if (!ticket) return null;
  ticket.status = "USED";
  ticket.usedAt = new Date().toISOString();
  ticket.scannedBy = scannerUserId;
  return ticket;
}

export async function appendScanLog(
  log: Omit<RuntimeScanLog, "id" | "createdAt">
): Promise<RuntimeScanLog> {
  const state = getRuntimeState();
  const entry: RuntimeScanLog = {
    ...log,
    id: `scan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString(),
  };
  state.scanLogs.unshift(entry);
  return entry;
}

export async function getAdminStats() {
  const state = getRuntimeState();
  const tickets = Array.from(state.tickets.values());
  const allBookings = Array.from(state.bookings.values());
  const paidBookings = allBookings.filter((b) => b.status === "PAID");
  const refundedBookings = allBookings.filter((b) => b.status === "REFUNDED");
  const failedBookings = allBookings.filter((b) => b.status === "FAILED");

  const grossAmount = paidBookings.reduce((sum, b) => sum + b.amount, 0);
  const refundedAmount = refundedBookings.reduce((sum, b) => sum + b.amount, 0);
  const netAmount = grossAmount - refundedAmount;

  const generalSold = tickets.filter(
    (t) => t.tier === "SECOND_CLASS" || t.tier === "STANDARD" || t.tier === "BASE"
  ).length;
  const premiumSold = tickets.filter(
    (t) => t.tier === "FIRST_CLASS" || t.tier === "VIP" || t.tier === "RECLINER"
  ).length;

  const ticketsCheckedIn = tickets.filter((t) => t.status === "USED").length;
  const remainingValid = tickets.filter((t) => t.status === "VALID").length;

  const whatsappFailures = state.deliveries.filter(
    (d) => d.provider === "WHATSAPP_CLOUD" && d.status === "FAILED"
  ).length;
  const invalidAttempts = state.scanLogs.filter(
    (s) => s.result === "FAKE_SIGNATURE" || s.result === "NOT_FOUND"
  ).length;
  const duplicateAttempts = state.scanLogs.filter(
    (s) => s.result === "ALREADY_USED"
  ).length;

  return {
    totalEvents: state.events.length,
    totalShows: state.shows.length,
    totalBookings: paidBookings.length,
    totalTicketsIssued: tickets.length,
    generalTicketsSold: generalSold,
    premiumTicketsSold: premiumSold,
    ticketsCheckedIn,
    remainingValidAdmissions: remainingValid,
    totalRevenueInr: grossAmount,
    refundedAmountInr: refundedAmount,
    netCollectedInr: netAmount,
    failedPaymentsCount: failedBookings.length,
    whatsappDeliveryFailures: whatsappFailures,
    invalidQrAttempts: invalidAttempts,
    duplicateScanAttempts: duplicateAttempts,
    recentScans: state.scanLogs.slice(0, 30),
    blockedAttempts: state.scanLogs.filter((s) => s.result !== "GENUINE").length,
  };
}

export async function findTicketByAdmissionTokenHash(
  tokenHash: string
): Promise<RuntimeTicket | null> {
  const state = getRuntimeState();
  const id = state.ticketsByTokenHash.get(tokenHash);
  if (id) {
    return state.tickets.get(id) ?? null;
  }
  return (
    Array.from(state.tickets.values()).find(
      (t) => t.admissionTokenHash === tokenHash
    ) ?? null
  );
}

export async function findGroupPassByTokenHash(tokenHash: string): Promise<{
  groupPass: RuntimeGroupPass;
  booking: RuntimeBooking;
  tickets: RuntimeTicket[];
} | null> {
  const state = getRuntimeState();
  const bookingId = state.groupPassByTokenHash.get(tokenHash);
  const groupPass = bookingId
    ? state.groupPasses.get(bookingId)
    : Array.from(state.groupPasses.values()).find(
        (g) => g.tokenHash === tokenHash
      );
  if (!groupPass) return null;

  const booking = state.bookings.get(groupPass.bookingId);
  if (!booking) return null;

  const tickets = Array.from(state.tickets.values()).filter(
    (t) => t.bookingId === booking.id
  );
  return { groupPass, booking, tickets };
}

export async function redeemTicketAtomically(
  ticketId: string,
  scannerUserId: string,
  gateId?: string
): Promise<{
  ok: boolean;
  reason?: "NOT_FOUND" | "ALREADY_USED" | "REVOKED";
  ticket?: RuntimeTicket;
}> {
  const state = getRuntimeState();
  const ticket = state.tickets.get(ticketId);
  if (!ticket) return { ok: false, reason: "NOT_FOUND" };
  if (ticket.status === "REVOKED" || ticket.status === "CANCELLED") {
    return { ok: false, reason: "REVOKED", ticket };
  }
  if (ticket.status === "USED") {
    return { ok: false, reason: "ALREADY_USED", ticket };
  }
  ticket.status = "USED";
  ticket.usedAt = new Date().toISOString();
  ticket.usedGate = gateId || "Gate 1";
  ticket.scannedBy = scannerUserId;
  return { ok: true, ticket };
}

export async function redeemGroupAttendeesAtomically(params: {
  bookingId: string;
  ticketIds: string[];
  scannerUserId: string;
  gateId?: string;
  idempotencyKey?: string;
}): Promise<{
  ok: boolean;
  admitted: RuntimeTicket[];
  alreadyUsed: RuntimeTicket[];
  revoked: RuntimeTicket[];
  remainingValidCount: number;
  error?: string;
}> {
  const state = getRuntimeState();
  const booking = state.bookings.get(params.bookingId);
  if (!booking || booking.status !== "PAID") {
    return {
      ok: false,
      admitted: [],
      alreadyUsed: [],
      revoked: [],
      remainingValidCount: 0,
      error: "Booking not found or not paid.",
    };
  }

  const bookingTickets = Array.from(state.tickets.values()).filter(
    (t) => t.bookingId === params.bookingId
  );

  if (params.idempotencyKey && state.scanIdempotency.has(params.idempotencyKey)) {
    const admitted = bookingTickets.filter((t) => params.ticketIds.includes(t.id));
    return {
      ok: true,
      admitted,
      alreadyUsed: [],
      revoked: [],
      remainingValidCount: bookingTickets.filter((t) => t.status === "VALID").length,
    };
  }

  const targetSet = new Set(params.ticketIds);
  const targets = bookingTickets.filter((t) => targetSet.has(t.id));
  if (targets.length === 0) {
    return {
      ok: false,
      admitted: [],
      alreadyUsed: [],
      revoked: [],
      remainingValidCount: bookingTickets.filter((t) => t.status === "VALID").length,
      error: "Select at least one valid attendee to admit.",
    };
  }

  const admitted: RuntimeTicket[] = [];
  const alreadyUsed: RuntimeTicket[] = [];
  const revoked: RuntimeTicket[] = [];
  const now = new Date().toISOString();

  for (const t of targets) {
    if (t.status === "USED") {
      alreadyUsed.push(t);
    } else if (t.status === "REVOKED" || t.status === "CANCELLED") {
      revoked.push(t);
    } else if (t.status === "VALID") {
      t.status = "USED";
      t.usedAt = now;
      t.usedGate = params.gateId || "Gate 1";
      t.scannedBy = params.scannerUserId;
      admitted.push(t);
    }
  }

  if (params.idempotencyKey) {
    state.scanIdempotency.add(params.idempotencyKey);
  }

  const remainingValidCount = bookingTickets.filter(
    (t) => t.status === "VALID"
  ).length;

  return {
    ok: admitted.length > 0,
    admitted,
    alreadyUsed,
    revoked,
    remainingValidCount,
    error:
      admitted.length === 0
        ? "Selected attendees are already checked in or revoked."
        : undefined,
  };
}

export async function revokeAndReissueTicket(params: {
  ticketId: string;
  adminUserId: string;
  reason: string;
}): Promise<{ ok: boolean; ticket?: RuntimeTicket; error?: string }> {
  const state = getRuntimeState();
  const ticket = state.tickets.get(params.ticketId);
  if (!ticket) return { ok: false, error: "Ticket not found." };
  if (ticket.status === "USED") {
    return { ok: false, error: "Cannot reissue an already redeemed ticket." };
  }
  if (ticket.admissionTokenHash) {
    state.ticketsByTokenHash.delete(ticket.admissionTokenHash);
  }
  const envType = ticket.isTestTicket ? "dev" : "prod";
  const nextCred = generateOpaqueAdmissionToken(envType, "INDIVIDUAL");
  ticket.qrPayload = nextCred.token;
  ticket.qrSignature = nextCred.signature;
  ticket.admissionTokenHash = nextCred.tokenHash;
  ticket.nonce = generateNonce();
  ticket.status = "VALID";
  state.ticketsByTokenHash.set(nextCred.tokenHash, ticket.id);

  await appendScanLog({
    ticketId: ticket.id,
    bookingId: ticket.bookingId,
    ticketCode: ticket.ticketCode,
    credentialType: "INDIVIDUAL",
    action: "REISSUE",
    scannerUserId: params.adminUserId,
    result: "REVOKED",
    reason: `Reissued by admin: ${params.reason}`,
  });

  return { ok: true, ticket };
}

export async function revokeAndReissueGroupPass(params: {
  bookingId: string;
  adminUserId: string;
  reason: string;
}): Promise<{ ok: boolean; groupPass?: RuntimeGroupPass; error?: string }> {
  const state = getRuntimeState();
  const groupPass = state.groupPasses.get(params.bookingId);
  if (!groupPass) return { ok: false, error: "Group pass not found." };

  state.groupPassByTokenHash.delete(groupPass.tokenHash);
  const envType = groupPass.isTestTicket ? "dev" : "prod";
  const nextCred = generateOpaqueAdmissionToken(envType, "GROUP");
  groupPass.qrPayload = nextCred.token;
  groupPass.tokenHash = nextCred.tokenHash;
  groupPass.revokedAt = null;
  groupPass.revokedReason = null;
  state.groupPassByTokenHash.set(nextCred.tokenHash, params.bookingId);

  await appendScanLog({
    ticketId: null,
    bookingId: params.bookingId,
    ticketCode: groupPass.bookingCode,
    credentialType: "GROUP",
    action: "REISSUE",
    scannerUserId: params.adminUserId,
    result: "REVOKED",
    reason: `Group pass reissued by admin: ${params.reason}`,
  });

  return { ok: true, groupPass };
}

export async function saveBookingConsent(
  record: Omit<RuntimeConsentRecord, "acceptedAt">
): Promise<RuntimeConsentRecord> {
  const state = getRuntimeState();
  const entry: RuntimeConsentRecord = {
    ...record,
    acceptedAt: new Date().toISOString(),
  };
  state.consentsByBooking.set(record.bookingId, entry);
  return entry;
}

export async function getBookingConsent(
  bookingId: string
): Promise<RuntimeConsentRecord | null> {
  return getRuntimeState().consentsByBooking.get(bookingId) ?? null;
}

export async function dispatchBookingWhatsAppNotification(
  bookingId: string,
  messageType: "TICKET_PACKAGE" | "RESEND" = "TICKET_PACKAGE"
): Promise<RuntimeMessageDelivery | null> {
  const state = getRuntimeState();
  const booking = state.bookings.get(bookingId);
  if (!booking || booking.status !== "PAID" || !booking.purchaserPhone) {
    return null;
  }

  // Idempotent guard for automatic initial delivery
  if (
    messageType === "TICKET_PACKAGE" &&
    state.deliveries.some(
      (d) =>
        d.bookingId === bookingId &&
        d.messageType === "TICKET_PACKAGE" &&
        d.status === "SENT"
    )
  ) {
    return null;
  }

  const tickets = Array.from(state.tickets.values()).filter(
    (t) => t.bookingId === bookingId
  );
  const show = state.shows.find((s) => s.id === booking.showId);
  const event = show ? state.events.find((e) => e.id === show.eventId) : null;

  const premCount = tickets.filter((t) => t.tier === "FIRST_CLASS").length;
  const genCount = tickets.length - premCount;
  const parts: string[] = [];
  if (premCount > 0) parts.push(`${premCount} First Class`);
  if (genCount > 0) parts.push(`${genCount} Second Class`);

  const now = new Date().toISOString();
  const delivery: RuntimeMessageDelivery = {
    id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    bookingId,
    provider: "WHATSAPP_CLOUD",
    messageType,
    recipient: booking.purchaserPhone,
    providerMessageId: null,
    status: "QUEUED",
    retryCount: 0,
    lastError: null,
    createdAt: now,
    updatedAt: now,
  };
  state.deliveries.unshift(delivery);

  const res = await sendWhatsAppTicketPackage({
    phone: booking.purchaserPhone,
    bookingCode: booking.bookingCode,
    eventTitle: event?.title || "Avengers: Doomsday",
    ticketCount: tickets.length,
    categoriesSummary: parts.join(", ") || `${tickets.length} Pass(es)`,
    passUrl: `${BRAND_CONFIG.url}/bookings/${booking.id}`,
  });

  delivery.updatedAt = new Date().toISOString();
  if (res.ok) {
    delivery.status = "SENT";
    delivery.providerMessageId = res.messageId || null;
  } else {
    delivery.status = "FAILED";
    delivery.lastError = res.error || "Delivery failed.";
  }

  return delivery;
}

export async function listMessageDeliveries(): Promise<RuntimeMessageDelivery[]> {
  return getRuntimeState().deliveries;
}

export async function correctTicketAttendeeName(params: {
  ticketId: string;
  updatedName: string;
  adminUserId: string;
  reason: string;
}): Promise<{ ok: boolean; ticket?: RuntimeTicket; error?: string }> {
  const state = getRuntimeState();
  const ticket = state.tickets.get(params.ticketId);
  if (!ticket) return { ok: false, error: "Ticket not found." };

  const normalized = normalizeAttendeeName(params.updatedName);
  if (!normalized) return { ok: false, error: "Updated name cannot be empty." };
  if (!params.reason.trim()) {
    return { ok: false, error: "Correction reason is required for audit trail." };
  }

  const previousName = ticket.holderName;
  ticket.holderName = normalized;
  if (!ticket.nameCorrections) ticket.nameCorrections = [];
  ticket.nameCorrections.push({
    previousName,
    updatedName: normalized,
    adminUserId: params.adminUserId,
    reason: params.reason.trim(),
    createdAt: new Date().toISOString(),
  });

  return { ok: true, ticket };
}

export async function getArtworkConfig(): Promise<ArtworkConfig> {
  return getRuntimeState().artworkConfig;
}

export async function updateArtworkConfig(
  patch: Partial<Omit<ArtworkConfig, "updatedAt">>
): Promise<ArtworkConfig> {
  const state = getRuntimeState();
  state.artworkConfig = {
    ...state.artworkConfig,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  return state.artworkConfig;
}

export async function listAdminBookings() {
  const state = getRuntimeState();
  return {
    bookings: Array.from(state.bookings.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    ),
    tickets: Array.from(state.tickets.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    ),
    groupPasses: Array.from(state.groupPasses.values()),
    deliveries: state.deliveries,
  };
}
