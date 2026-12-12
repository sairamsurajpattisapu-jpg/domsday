/**
 * Shared Ticket Design System for JAI CINEMA VIZAG
 * Used across the interactive Digital Collectible Pass, High-Res PNG Export,
 * Print-Ready PDF Pass, and Google Wallet metadata.
 */

export const TICKET_PALETTE = {
  obsidian: "#080A09",
  forest: "#10271C",
  emerald: "#174D32",
  emeraldBright: "#39C878",
  silver: "#C5CBC8",
  ivory: "#F0F1E9",
  gold: "#A99B73",
  muted: "#8C9490",
  border: "#23332B",
} as const;

export const AUTHORITATIVE_PASS_META = {
  organizer: "JAI CINEMA VIZAG",
  presentsLabel: "JAI CINEMA VIZAG PRESENTS",
  tagline: "ANSWERS TO YOU ALL",
  movieTitle: "AVENGERS: DOOMSDAY",
  eventTitle: "VIZAG FAN SHOW",
  venueShort: "SREE LEELA MAHAL",
  venueFull: "Sree Leela Mahal 4K Dolby Atmos, Visakhapatnam",
  language: "Telugu",
  format: "2D",
  admitLabel: "One person",
  referenceCapacity: 526,
} as const;

export function formatSeatClassLabel(tier: string): string {
  switch (tier.toUpperCase()) {
    case "FIRST_CLASS":
    case "VIP":
    case "RECLINER":
      return "First Class";
    case "SECOND_CLASS":
    case "STANDARD":
    case "BASE":
      return "Second Class";
    default:
      return tier.replace(/_/g, " ");
  }
}

/**
 * Converts canonical internal seat IDs like `FC-F-13` or `SC-E-08` into
 * customer-friendly labels like `F13` and `E8`.
 */
export function formatHumanSeatNumber(seatLabel: string): string {
  const parts = seatLabel.split("-");
  if (parts.length === 3) {
    const row = parts[1];
    const num = parseInt(parts[2], 10);
    return `${row}${Number.isFinite(num) ? num : parts[2]}`;
  }
  return seatLabel;
}

export function formatTicketSeatDisplay(seatLabel: string, tier: string): {
  seatClass: string;
  seatNumber: string;
  combined: string;
} {
  const seatClass = formatSeatClassLabel(tier);
  const seatNumber = formatHumanSeatNumber(seatLabel);
  return {
    seatClass,
    seatNumber,
    combined: `${seatClass} — ${seatNumber}`,
  };
}

export function formatShowDateTimeIST(iso: string): {
  dateUpper: string;
  dateFormatted: string;
  timeIST: string;
} {
  const d = new Date(iso);
  const dateFormatted = d.toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
  const timeShort = d.toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
  return {
    dateUpper: dateFormatted.toUpperCase(),
    dateFormatted,
    timeIST: `${timeShort.toUpperCase()} IST`,
  };
}

export function formatCollectibleSerial(serialNumber?: number): string {
  const n = serialNumber && serialNumber > 0 ? serialNumber : 1;
  return `NO. ${String(n).padStart(3, "0")} / ${AUTHORITATIVE_PASS_META.referenceCapacity}`;
}

export function escapeXml(unsafe: string): string {
  return unsafe
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Original Doctor Doom-inspired obsidian, deep forest green, metallic silver & muted gold
 * architectural fallback artwork SVG for passes when no client-uploaded artwork is present.
 */
export function buildDoomArchitecturalSvgLayer(
  width: number,
  height: number
): string {
  const cx = width / 2;
  const cy = Math.round(height * 0.36);
  const r1 = Math.round(width * 0.38);
  const r2 = Math.round(width * 0.27);
  const r3 = Math.round(width * 0.16);
  return `
    <defs>
      <radialGradient id="doomGlow" cx="50%" cy="35%" r="65%">
        <stop offset="0%" stop-color="#174D32" stop-opacity="0.72" />
        <stop offset="45%" stop-color="#10271C" stop-opacity="0.58" />
        <stop offset="100%" stop-color="#080A09" stop-opacity="0.98" />
      </radialGradient>
      <linearGradient id="metalBeam" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#C5CBC8" stop-opacity="0.22" />
        <stop offset="50%" stop-color="#A99B73" stop-opacity="0.14" />
        <stop offset="100%" stop-color="#080A09" stop-opacity="0.0" />
      </linearGradient>
    </defs>
    <rect width="${width}" height="${height}" fill="#080A09" />
    <rect width="${width}" height="${height}" fill="url(#doomGlow)" />
    <polygon points="${cx},0 ${width},${Math.round(height * 0.45)} ${cx},${Math.round(height * 0.72)} 0,${Math.round(height * 0.45)}" fill="url(#metalBeam)" opacity="0.45" />
    <circle cx="${cx}" cy="${cy}" r="${r1}" fill="none" stroke="#A99B73" stroke-opacity="0.22" stroke-width="1.5" />
    <circle cx="${cx}" cy="${cy}" r="${r2}" fill="none" stroke="#C5CBC8" stroke-opacity="0.18" stroke-width="1" stroke-dasharray="6 8" />
    <circle cx="${cx}" cy="${cy}" r="${r3}" fill="none" stroke="#174D32" stroke-opacity="0.65" stroke-width="2" />
    <polygon points="${cx},${cy - r2} ${cx + Math.round(r2 * 0.86)},${cy + Math.round(r2 * 0.5)} ${cx - Math.round(r2 * 0.86)},${cy + Math.round(r2 * 0.5)}" fill="none" stroke="#C5CBC8" stroke-opacity="0.14" stroke-width="1.2" />
    <line x1="${cx}" y1="${Math.round(height * 0.08)}" x2="${cx}" y2="${Math.round(height * 0.62)}" stroke="#A99B73" stroke-opacity="0.15" stroke-width="1" />
  `;
}
