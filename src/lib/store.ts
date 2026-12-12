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
} from "@/lib/ticket-crypto";
import { normalizeAttendeeName } from "@/lib/attendee-validation";
import { SEAT_LOCK_TTL_SECONDS } from "@/lib/redis";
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

export const previewEvent: CatalogEvent = {
  ...INITIAL_EVENTS[0],
  id: "preview-only",
  status: "COMING_SOON",
  subtitle: "DEMO — NOT VALID FOR ENTRY",
  fanShowMeta: { ...INITIAL_EVENTS[0].fanShowMeta!, availabilityLabel: "Sample show · Demo only" },
};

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

type PersistedSeatMap = SeatDefinition[] | {
  seats?: SeatDefinition[];
  blockedSeats?: string[];
  unallocatedSeats?: string[];
};

function toCatalogEvent(e: {
  id: string; slug: string; title: string; subtitle: string | null; category: string;
  language: string; durationMin: number; rating: string; releaseDate: Date;
  status: "NOW_SHOWING" | "COMING_SOON" | "ARCHIVED"; isFeatured: boolean;
  posterUrl: string; bannerUrl: string; trailerUrl: string | null; synopsis: string;
  castJson: unknown; tags: string[];
}): CatalogEvent {
  return { id: e.id, slug: e.slug, title: e.title, subtitle: e.subtitle,
    category: e.category, language: e.language, durationMin: e.durationMin,
    rating: e.rating, releaseDate: e.releaseDate.toISOString(), status: e.status,
    isFeatured: e.isFeatured, isFanShow: e.category.toLowerCase().includes("fan show"),
    posterUrl: e.posterUrl, bannerUrl: e.bannerUrl, trailerUrl: e.trailerUrl,
    synopsis: e.synopsis, cast: Array.isArray(e.castJson) ? e.castJson as CatalogEvent["cast"] : [], tags: e.tags };
}

function unpackSeatMap(value: unknown): { seats: SeatDefinition[]; blockedSeats: string[]; unallocatedSeats: string[] } {
  const map = value as PersistedSeatMap;
  if (Array.isArray(map)) return { seats: map, blockedSeats: [], unallocatedSeats: [] };
  return { seats: Array.isArray(map?.seats) ? map.seats : [], blockedSeats: map?.blockedSeats ?? [], unallocatedSeats: map?.unallocatedSeats ?? [] };
}

function toCatalogShow(show: { id: string; eventId: string; screenId: string; startTime: Date; basePrice: number; vipPrice: number; reclinerPrice: number; published: boolean; screen: { name: string; format: string; seatMapJson: unknown; venue: { name: string; city: string } } }): CatalogShow {
  const layout = unpackSeatMap(show.screen.seatMapJson);
  return { id: show.id, eventId: show.eventId, screenId: show.screenId,
    venueName: show.screen.venue.name, venueCity: show.screen.venue.city,
    screenName: show.screen.name, format: show.screen.format,
    startTime: show.startTime.toISOString(), basePrice: show.basePrice,
    vipPrice: show.vipPrice, reclinerPrice: show.reclinerPrice,
    firstClassPrice: show.vipPrice, secondClassPrice: show.basePrice,
    published: show.published, blockedSeats: layout.blockedSeats,
    unallocatedSeats: layout.unallocatedSeats, seatMap: layout.seats };
}

function toRuntimeLock(lock: { id: string; showId: string; userId: string | null; sessionId: string; seatsJson: unknown; purchaserName: string | null; purchaserPhone: string | null; purchaserEmail: string | null; totalAmount: number; expiresAt: Date; status: RuntimeLock["status"]; attendees: { seatLabel: string; attendeeName: string }[] }): RuntimeLock {
  const seats = Array.isArray(lock.seatsJson) ? lock.seatsJson as RuntimeLock["seats"] : [];
  const attendeesBySeat = Object.fromEntries(lock.attendees.map((a) => [a.seatLabel, a.attendeeName]));
  const convenienceFee = Math.round(lock.totalAmount * .05);
  const taxAmount = Math.round(convenienceFee * .18);
  return { id: lock.id, showId: lock.showId, userId: lock.userId, sessionId: lock.sessionId, seats,
    purchaserName: lock.purchaserName ?? undefined, purchaserPhone: lock.purchaserPhone ?? undefined,
    purchaserEmail: lock.purchaserEmail ?? undefined, attendeesBySeat, totalAmount: lock.totalAmount,
    convenienceFee, taxAmount, grandTotal: lock.totalAmount + convenienceFee + taxAmount,
    expiresAt: lock.expiresAt.toISOString(), status: lock.status };
}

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
  let items = (await prisma.event.findMany({
    orderBy: [{ isFeatured: "desc" }, { releaseDate: "asc" }],
  })).map(toCatalogEvent);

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
      (await listAllShows(true)).filter((s) => s.venueName.toLowerCase().includes(filters.venue!.toLowerCase()) || s.venueCity.toLowerCase().includes(filters.venue!.toLowerCase())).map((s) => s.eventId)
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
      (await listAllShows(true)).filter((s) => s.startTime.startsWith(filters.date!)).map((s) => s.eventId)
    );
    items = items.filter((e) => matchingEventIds.has(e.id));
  }

  return items;
}

export async function getEventBySlug(slug: string): Promise<{
  event: CatalogEvent | null;
  shows: CatalogShow[];
}> {
  const record = await prisma.event.findUnique({ where: { slug } });
  const event = record && record.status !== "ARCHIVED" ? toCatalogEvent(record) : null;
  if (!event) return { event: null, shows: [] };

  const now = new Date();
  const shows = (await prisma.show.findMany({ where: { eventId: event.id, published: true, status: "SCHEDULED", AND: [{ OR: [{ bookingOpenAt: null }, { bookingOpenAt: { lte: now } }] }, { OR: [{ bookingCloseAt: null }, { bookingCloseAt: { gt: now } }] }] }, include: { screen: { include: { venue: true } } }, orderBy: { startTime: "asc" } })).map(toCatalogShow);
  return { event, shows };
}

export async function upsertAdminEvent(input: CatalogEvent): Promise<CatalogEvent> {
  const data = { slug: input.slug, title: input.title, subtitle: input.subtitle, category: input.category, language: input.language, durationMin: input.durationMin ?? 0, rating: input.rating ?? "TBA", releaseDate: new Date(input.releaseDate ?? Date.now()), status: input.status, isFeatured: input.isFeatured, posterUrl: input.posterUrl ?? "", bannerUrl: input.bannerUrl ?? "", trailerUrl: input.trailerUrl, synopsis: input.synopsis, castJson: input.cast, tags: input.tags };
  const event = await prisma.$transaction(async (tx) => {
    if (input.isFeatured) await tx.event.updateMany({ data: { isFeatured: false } });
    return tx.event.upsert({ where: { id: input.id }, update: data, create: { id: input.id, ...data } });
  });
  return toCatalogEvent(event);
}

export async function deleteAdminEvent(id: string): Promise<boolean> {
  const result = await prisma.event.deleteMany({ where: { id } });
  return result.count > 0;
}

export async function listAllShows(publishedOnly = true): Promise<CatalogShow[]> {
  const shows = await prisma.show.findMany({ where: publishedOnly ? { published: true, status: "SCHEDULED" } : undefined, include: { screen: { include: { venue: true } } }, orderBy: { startTime: "asc" } });
  return shows.map(toCatalogShow);
}

export async function upsertAdminShow(show: CatalogShow): Promise<CatalogShow> {
  const seatMapJson = JSON.parse(JSON.stringify({ seats: show.seatMap, blockedSeats: show.blockedSeats ?? [], unallocatedSeats: show.unallocatedSeats ?? [] }));
  const screen = await prisma.screen.upsert({ where: { id: show.screenId }, update: { name: show.screenName, format: show.format, seatMapJson }, create: { id: show.screenId, venue: { connectOrCreate: { where: { id: `venue_${show.screenId}` }, create: { id: `venue_${show.screenId}`, name: show.venueName, city: show.venueCity, address: show.venueCity } } }, name: show.screenName, format: show.format, seatMapJson } });
  const result = await prisma.show.upsert({ where: { id: show.id }, update: { eventId: show.eventId, screenId: screen.id, startTime: new Date(show.startTime), basePrice: show.basePrice, vipPrice: show.vipPrice, reclinerPrice: show.reclinerPrice, published: show.published }, create: { id: show.id, eventId: show.eventId, screenId: screen.id, startTime: new Date(show.startTime), basePrice: show.basePrice, vipPrice: show.vipPrice, reclinerPrice: show.reclinerPrice, published: show.published }, include: { screen: { include: { venue: true } } } });
  return toCatalogShow(result);
}

export async function deleteAdminShow(id: string): Promise<boolean> {
  const result = await prisma.show.deleteMany({ where: { id } });
  return result.count > 0;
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
  const record = await prisma.show.findFirst({ where: { id: showId, published: true, status: "SCHEDULED" }, include: { event: true, screen: { include: { venue: true } } } });
  const show = record ? toCatalogShow(record) : null;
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
  const event = toCatalogEvent(record!.event);
  const now = new Date();
  await prisma.$transaction([
    prisma.seatLock.updateMany({ where: { showId, status: "ACTIVE", expiresAt: { lte: now } }, data: { status: "EXPIRED" } }),
    prisma.seatReservation.deleteMany({ where: { showId, paid: false, expiresAt: { lte: now } } }),
  ]);
  const reservations = await prisma.seatReservation.findMany({ where: { showId } });
  const soldSeats = reservations.filter((r) => r.paid).map((r) => r.seatLabel);
  const lockedSeats = reservations.filter((r) => !r.paid && r.expiresAt && r.expiresAt > now).map((r) => r.seatLabel);

  return {
    show,
    event,
    soldSeats,
    lockedSeats,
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

  const data = await getShowWithSeats(showId);
  const show = data.show;
  if (!show) return { ok: false, error: "Show not found or not published." };

  const sold = new Set(data.soldSeats);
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
  const expiresAt = new Date(Date.now() + SEAT_LOCK_TTL_SECONDS * 1000);
  try {
    const lock = await prisma.$transaction(async (tx) => {
      await tx.seatReservation.deleteMany({ where: { showId, paid: false, expiresAt: { lte: new Date() } } });
      const created = await tx.seatLock.create({ data: { showId, userId, sessionId, seatsJson: seats, totalAmount: subtotal, expiresAt } });
      await tx.seatReservation.createMany({ data: seats.map((seat) => ({ showId, seatLabel: seat.label, lockId: created.id, expiresAt })), skipDuplicates: false });
      return tx.seatLock.findUniqueOrThrow({ where: { id: created.id }, include: { attendees: true } });
    });
    return { ok: true, lock: toRuntimeLock(lock) };
  } catch (error: unknown) {
    const code = (error as { code?: string }).code;
    if (code === "P2002") return { ok: false, error: "One or more seats were just reserved by another customer. Please choose different seats." };
    throw error;
  }
}

export async function getLockById(lockId: string): Promise<RuntimeLock | null> {
  const record = await prisma.seatLock.findUnique({ where: { id: lockId }, include: { attendees: true } });
  const lock = record ? toRuntimeLock(record) : null;
  if (!lock) return null;

  if (
    lock.status === "ACTIVE" &&
    new Date(lock.expiresAt).getTime() <= Date.now()
  ) {
    await prisma.$transaction([prisma.seatLock.update({ where: { id: lock.id }, data: { status: "EXPIRED" } }), prisma.seatReservation.deleteMany({ where: { lockId, paid: false } })]);
    lock.status = "EXPIRED";
  }
  return lock;
}

export async function releaseLockById(lockId: string): Promise<void> {
  await prisma.$transaction([prisma.seatLock.updateMany({ where: { id: lockId, status: "ACTIVE" }, data: { status: "RELEASED" } }), prisma.seatReservation.deleteMany({ where: { lockId, paid: false } })]);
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

  const saved = await prisma.$transaction(async (tx) => {
    await tx.seatLock.update({ where: { id: lock.id }, data: { purchaserName: normalizeAttendeeName(params.purchaserName), purchaserPhone: params.purchaserPhone.trim(), purchaserEmail: params.purchaserEmail?.trim() || null } });
    await tx.reservationAttendee.deleteMany({ where: { lockId: lock.id } });
    await tx.reservationAttendee.createMany({ data: Object.entries(bySeat).map(([seatLabel, attendeeName]) => ({ lockId: lock.id, seatLabel, attendeeName, seatTier: lock.seats.find((seat) => seat.label === seatLabel)?.tier ?? "STANDARD" })) });
    return tx.seatLock.findUniqueOrThrow({ where: { id: lock.id }, include: { attendees: true } });
  });
  return { ok: true, lock: toRuntimeLock(saved) };
}

export async function createOrGetPendingBooking(params: {
  lockId: string;
  userId: string;
  razorpayOrderId: string;
}): Promise<RuntimeBooking | null> {
  const lock = await getLockById(params.lockId);
  if (!lock || lock.status !== "ACTIVE") return null;
  const booking = await prisma.booking.upsert({ where: { lockId: lock.id }, update: { purchaserName: lock.purchaserName, purchaserPhone: lock.purchaserPhone, purchaserEmail: lock.purchaserEmail }, create: { bookingCode: generateBookingCode(), userId: params.userId, showId: lock.showId, lockId: lock.id, purchaserName: lock.purchaserName, purchaserPhone: lock.purchaserPhone, purchaserEmail: lock.purchaserEmail, razorpayOrderId: params.razorpayOrderId, amount: lock.grandTotal } });
  return { id: booking.id, bookingCode: booking.bookingCode, userId: booking.userId, showId: booking.showId, lockId: booking.lockId!, purchaserName: booking.purchaserName ?? undefined, purchaserPhone: booking.purchaserPhone ?? undefined, purchaserEmail: booking.purchaserEmail ?? undefined, razorpayOrderId: booking.razorpayOrderId!, razorpayPaymentId: booking.razorpayPaymentId, amount: booking.amount, currency: booking.currency, status: booking.status, createdAt: booking.createdAt.toISOString() };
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
  const outcome = await prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({ where: { razorpayOrderId: params.razorpayOrderId }, include: { lock: { include: { attendees: true } }, show: { include: { event: true, screen: { include: { venue: true } } } }, tickets: true } });
    if (!booking || !booking.lock) return { error: "Booking order not found." } as const;
    if (booking.status === "PAID") return { booking, tickets: booking.tickets, existing: true } as const;
    if (booking.lock.status !== "ACTIVE" || booking.lock.expiresAt <= new Date()) return { error: "Seat reservation expired." } as const;
    const seats = booking.lock.seatsJson as RuntimeLock["seats"];
    if (booking.lock.attendees.length !== seats.length) return { error: "Attendee information is incomplete." } as const;
    const reservations = await tx.seatReservation.findMany({ where: { lockId: booking.lock.id } });
    if (reservations.length !== seats.length || reservations.some((r) => r.paid)) return { error: "Seat reservation is no longer valid." } as const;
    await tx.seatReservation.updateMany({ where: { lockId: booking.lock.id }, data: { paid: true, expiresAt: null } });
    await tx.seatLock.update({ where: { id: booking.lock.id }, data: { status: "CONVERTED" } });
    const paidBooking = await tx.booking.update({ where: { id: booking.id }, data: { status: "PAID", razorpayPaymentId: params.razorpayPaymentId } });
    const issued = [];
    for (const seat of seats) {
      const credential = generateOpaqueAdmissionToken("prod", "INDIVIDUAL");
      const holderName = booking.lock.attendees.find((a) => a.seatLabel === seat.label)?.attendeeName ?? params.holderName;
      issued.push(await tx.ticket.create({ data: { ticketCode: generateTicketCode(), bookingId: booking.id, showId: booking.showId, userId: booking.userId, seatLabel: seat.label, tier: seat.tier, price: seat.price, holderName, qrPayload: credential.token, qrSignature: credential.signature, admissionTokenHash: credential.tokenHash, nonce: generateNonce() } }));
    }
    const group = generateOpaqueAdmissionToken("prod", "GROUP");
    const groupPass = await tx.ticketCredential.create({ data: { bookingId: booking.id, credentialType: "GROUP", tokenHash: group.tokenHash, qrPayload: group.token } });
    return { booking: paidBooking, tickets: issued, groupPass, show: booking.show } as const;
  });
  if ("error" in outcome) return { ok: false, error: outcome.error };
  const booking = outcome.booking;
  const runtimeBooking: RuntimeBooking = { id: booking.id, bookingCode: booking.bookingCode, userId: booking.userId, showId: booking.showId, lockId: booking.lockId!, purchaserName: booking.purchaserName ?? undefined, purchaserPhone: booking.purchaserPhone ?? undefined, purchaserEmail: booking.purchaserEmail ?? undefined, razorpayOrderId: booking.razorpayOrderId!, razorpayPaymentId: booking.razorpayPaymentId, amount: booking.amount, currency: booking.currency, status: booking.status, createdAt: booking.createdAt.toISOString() };
  const tickets = outcome.tickets.map((t) => ({ id: t.id, ticketCode: t.ticketCode, bookingId: t.bookingId, bookingCode: booking.bookingCode, showId: t.showId, userId: t.userId, holderName: t.holderName ?? params.holderName, eventTitle: "", venueName: "", screenName: "", showTime: "", seatLabel: t.seatLabel, tier: t.tier, price: t.price, qrPayload: t.qrPayload, qrSignature: t.qrSignature, admissionTokenHash: t.admissionTokenHash ?? undefined, nonce: t.nonce, status: t.status, usedAt: t.usedAt?.toISOString() ?? null, scannedBy: t.scannedBy, createdAt: t.createdAt.toISOString() }));
  return { ok: true, booking: runtimeBooking, tickets, groupPass: null };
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
