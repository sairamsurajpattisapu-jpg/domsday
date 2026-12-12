import { PDFDocument, rgb, StandardFonts, type PDFPage } from "pdf-lib";
import QRCode from "qrcode";
import sharp from "sharp";
import {
  AUTHORITATIVE_PASS_META,
  buildDoomArchitecturalSvgLayer,
  escapeXml,
  formatCollectibleSerial,
  formatShowDateTimeIST,
  formatTicketSeatDisplay,
} from "@/lib/ticket-design";

export interface TicketRenderData {
  ticketCode: string;
  serialNumber?: number;
  bookingCode: string;
  eventTitle: string;
  venueName: string;
  screenName: string;
  showTimeIso: string;
  seatLabel: string;
  tier: string;
  priceInr: number;
  holderName: string;
  qrPayload: string;
  isTestTicket?: boolean;
  frontArtworkDataUrl?: string | null;
}

function decodeDataUrlBuffer(dataUrl?: string | null): Buffer | null {
  if (!dataUrl || !dataUrl.startsWith("data:image/")) return null;
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx === -1) return null;
  const b64 = dataUrl.slice(commaIdx + 1);
  try {
    return Buffer.from(b64, "base64");
  } catch {
    return null;
  }
}

/**
 * Generates a high-contrast black-on-white QR PNG with a minimum 4-module quiet zone.
 */
export async function generateDoomsdayQrPng(
  qrPayload: string,
  width = 360
): Promise<Buffer> {
  return QRCode.toBuffer(qrPayload, {
    type: "png",
    width,
    margin: 4,
    errorCorrectionLevel: "M",
    color: {
      dark: "#080A09",
      light: "#FFFFFF",
    },
  });
}

/**
 * Generates a 1200x1800 public collectible PNG (NO admission QR, NO booking ref, NO secret token).
 */
export async function generateCollectiblePng(
  data: TicketRenderData,
  options?: { includeName?: boolean }
): Promise<Buffer> {
  const width = 1200;
  const height = 1800;
  const { seatClass, seatNumber } = formatTicketSeatDisplay(
    data.seatLabel,
    data.tier
  );
  const { dateUpper, timeIST } = formatShowDateTimeIST(data.showTimeIso);
  const serial = formatCollectibleSerial(data.serialNumber);

  const bgLayer = buildDoomArchitecturalSvgLayer(width, height);
  const includeName = Boolean(options?.includeName);

  const overlaySvg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
    ${bgLayer}
    <rect x="36" y="36" width="${width - 72}" height="${height - 72}" rx="34" fill="none" stroke="#A99B73" stroke-opacity="0.4" stroke-width="2" />
    <rect x="52" y="52" width="${width - 104}" height="${height - 104}" rx="26" fill="none" stroke="#C5CBC8" stroke-opacity="0.14" stroke-width="1" />

    <text x="88" y="128" fill="#F0F1E9" font-family="Arial, sans-serif" font-size="24" font-weight="bold" letter-spacing="8">${escapeXml(AUTHORITATIVE_PASS_META.organizer)}</text>
    <text x="88" y="160" fill="#A99B73" font-family="Arial, sans-serif" font-size="18" letter-spacing="7">PRESENTS</text>
    <text x="${width - 88}" y="128" fill="#C5CBC8" font-family="monospace" font-size="22" text-anchor="end">${escapeXml(serial)}</text>
    ${
      data.isTestTicket
        ? `<text x="${width - 88}" y="162" fill="#FBBF24" font-family="monospace" font-size="18" font-weight="bold" text-anchor="end">TEST PASS</text>`
        : ""
    }

    <text x="600" y="650" fill="#A99B73" font-family="Arial, sans-serif" font-size="26" font-weight="bold" letter-spacing="9" text-anchor="middle">${escapeXml(AUTHORITATIVE_PASS_META.eventTitle)}</text>
    <text x="600" y="760" fill="#F0F1E9" font-family="Georgia, serif" font-size="88" font-weight="bold" text-anchor="middle">${escapeXml(data.eventTitle.toUpperCase())}</text>
    <line x1="480" y1="825" x2="720" y2="825" stroke="#A99B73" stroke-opacity="0.65" stroke-width="2" />
    <text x="600" y="900" fill="#F0F1E9" font-family="Arial, sans-serif" font-size="30" font-weight="bold" letter-spacing="5" text-anchor="middle">${escapeXml(dateUpper)}  ·  ${escapeXml(timeIST)}</text>
    <text x="600" y="955" fill="#C5CBC8" font-family="Arial, sans-serif" font-size="26" letter-spacing="5" text-anchor="middle">${escapeXml(AUTHORITATIVE_PASS_META.venueShort)}</text>
    <text x="600" y="1015" fill="#39C878" font-family="Arial, sans-serif" font-size="24" font-weight="bold" letter-spacing="6" text-anchor="middle">${escapeXml(AUTHORITATIVE_PASS_META.language.toUpperCase())} • ${escapeXml(AUTHORITATIVE_PASS_META.format)}</text>

    <line x1="88" y1="1450" x2="${width - 88}" y2="1450" stroke="#C5CBC8" stroke-opacity="0.25" stroke-width="2" stroke-dasharray="12 10" />
    <circle cx="36" cy="1450" r="24" fill="#080A09" stroke="#A99B73" stroke-opacity="0.4" stroke-width="2" />
    <circle cx="${width - 36}" cy="1450" r="24" fill="#080A09" stroke="#A99B73" stroke-opacity="0.4" stroke-width="2" />

    ${
      includeName
        ? `
      <text x="88" y="1540" fill="#8C9490" font-family="Arial, sans-serif" font-size="20" letter-spacing="5">ATTENDEE</text>
      <text x="88" y="1595" fill="#F0F1E9" font-family="Arial, sans-serif" font-size="38" font-weight="bold">${escapeXml(data.holderName)}</text>
      <text x="88" y="1640" fill="#C5CBC8" font-family="Arial, sans-serif" font-size="24">${escapeXml(seatClass)}</text>
      <text x="${width - 88}" y="1540" fill="#8C9490" font-family="Arial, sans-serif" font-size="20" letter-spacing="5" text-anchor="end">SEAT</text>
      <text x="${width - 88}" y="1615" fill="#39C878" font-family="monospace" font-size="56" font-weight="bold" text-anchor="end">${escapeXml(seatNumber)}</text>
    `
        : `
      <text x="600" y="1595" fill="#C5CBC8" font-family="Arial, sans-serif" font-size="24" letter-spacing="6" text-anchor="middle">${escapeXml(AUTHORITATIVE_PASS_META.tagline)}</text>
    `
    }
  </svg>`;

  const customBuf = decodeDataUrlBuffer(data.frontArtworkDataUrl);
  if (customBuf) {
    const baseImg = await sharp(customBuf)
      .resize(width, height, { fit: "cover" })
      .modulate({ brightness: 0.45 })
      .png()
      .toBuffer();

    const textOnlySvg = overlaySvg.replace(bgLayer, "");
    return sharp(baseImg)
      .composite([{ input: Buffer.from(textOnlySvg), top: 0, left: 0 }])
      .png()
      .toBuffer();
  }

  return sharp(Buffer.from(overlaySvg)).png().toBuffer();
}

/**
 * Generates a 1200x1800 Admission Pass PNG matching the shared design system
 * with attendee name, human-readable seat & class, and scannable QR.
 */
export async function generateAdmissionPassPng(
  data: TicketRenderData
): Promise<Buffer> {
  const width = 1200;
  const height = 1800;
  const { seatClass, seatNumber } = formatTicketSeatDisplay(
    data.seatLabel,
    data.tier
  );
  const { dateFormatted, timeIST } = formatShowDateTimeIST(data.showTimeIso);
  const serial = formatCollectibleSerial(data.serialNumber);

  const qrBuf = await generateDoomsdayQrPng(data.qrPayload, 420);
  const bgLayer = buildDoomArchitecturalSvgLayer(width, height);

  const svg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
    ${bgLayer}
    <rect x="36" y="36" width="${width - 72}" height="${height - 72}" rx="34" fill="#0B110E" fill-opacity="0.88" stroke="#23332B" stroke-width="3" />
    <rect x="36" y="36" width="${width - 72}" height="130" rx="34" fill="#080A09" />

    <text x="84" y="102" fill="#F0F1E9" font-family="Arial, sans-serif" font-size="26" font-weight="bold" letter-spacing="6">${escapeXml(AUTHORITATIVE_PASS_META.organizer)}</text>
    <text x="84" y="136" fill="#A99B73" font-family="Arial, sans-serif" font-size="18" letter-spacing="4">OFFICIAL ADMISSION PASS</text>
    <text x="${width - 84}" y="102" fill="#39C878" font-family="monospace" font-size="24" font-weight="bold" text-anchor="end">${escapeXml(data.ticketCode)}</text>
    <text x="${width - 84}" y="136" fill="#C5CBC8" font-family="monospace" font-size="18" text-anchor="end">${escapeXml(serial)}${data.isTestTicket ? " · TEST PASS" : ""}</text>

    <text x="84" y="250" fill="#A99B73" font-family="Arial, sans-serif" font-size="20" letter-spacing="5">${escapeXml(AUTHORITATIVE_PASS_META.eventTitle)}</text>
    <text x="84" y="325" fill="#F0F1E9" font-family="Georgia, serif" font-size="60" font-weight="bold">${escapeXml(data.eventTitle.toUpperCase())}</text>
    <text x="84" y="375" fill="#C5CBC8" font-family="Arial, sans-serif" font-size="24">${escapeXml(data.venueName)}</text>

    <line x1="84" y1="420" x2="${width - 84}" y2="420" stroke="#23332B" stroke-width="2" />

    <text x="84" y="485" fill="#8C9490" font-family="Arial, sans-serif" font-size="20" letter-spacing="4">ATTENDEE</text>
    <text x="84" y="540" fill="#F0F1E9" font-family="Arial, sans-serif" font-size="42" font-weight="bold">${escapeXml(data.holderName)}</text>

    <text x="84" y="635" fill="#8C9490" font-family="Arial, sans-serif" font-size="20" letter-spacing="4">DATE</text>
    <text x="84" y="678" fill="#F0F1E9" font-family="Arial, sans-serif" font-size="28" font-weight="bold">${escapeXml(dateFormatted)}</text>
    <text x="640" y="635" fill="#8C9490" font-family="Arial, sans-serif" font-size="20" letter-spacing="4">SHOWTIME</text>
    <text x="640" y="678" fill="#F0F1E9" font-family="Arial, sans-serif" font-size="28" font-weight="bold">${escapeXml(timeIST)}</text>

    <text x="84" y="765" fill="#8C9490" font-family="Arial, sans-serif" font-size="20" letter-spacing="4">CLASS</text>
    <text x="84" y="810" fill="#F0F1E9" font-family="Arial, sans-serif" font-size="30" font-weight="bold">${escapeXml(seatClass)}</text>
    <text x="640" y="765" fill="#8C9490" font-family="Arial, sans-serif" font-size="20" letter-spacing="4">SEAT</text>
    <text x="640" y="820" fill="#39C878" font-family="monospace" font-size="52" font-weight="bold">${escapeXml(seatNumber)}</text>

    <text x="84" y="900" fill="#8C9490" font-family="Arial, sans-serif" font-size="20" letter-spacing="4">LANGUAGE / FORMAT</text>
    <text x="84" y="942" fill="#C5CBC8" font-family="Arial, sans-serif" font-size="26">${escapeXml(AUTHORITATIVE_PASS_META.language)} · ${escapeXml(AUTHORITATIVE_PASS_META.format)}</text>
    <text x="640" y="900" fill="#8C9490" font-family="Arial, sans-serif" font-size="20" letter-spacing="4">BOOKING REF</text>
    <text x="640" y="942" fill="#C5CBC8" font-family="monospace" font-size="26">${escapeXml(data.bookingCode)}</text>

    <rect x="350" y="1060" width="500" height="500" rx="24" fill="#FFFFFF" />
    <text x="600" y="1640" fill="#A99B73" font-family="Arial, sans-serif" font-size="22" font-weight="bold" letter-spacing="5" text-anchor="middle">ADMIT: ONE PERSON · PRESENT AT ENTRY</text>
    <text x="600" y="1685" fill="#8C9490" font-family="Arial, sans-serif" font-size="18" letter-spacing="4" text-anchor="middle">${escapeXml(AUTHORITATIVE_PASS_META.tagline)}</text>
  </svg>`;

  return sharp(Buffer.from(svg))
    .composite([{ input: qrBuf, top: 1100, left: 390 }])
    .png()
    .toBuffer();
}

async function drawPdfPassOnPage(
  pdfDoc: PDFDocument,
  page: PDFPage,
  data: TicketRenderData,
  fonts: {
    bold: Awaited<ReturnType<PDFDocument["embedFont"]>>;
    regular: Awaited<ReturnType<PDFDocument["embedFont"]>>;
    mono: Awaited<ReturnType<PDFDocument["embedFont"]>>;
  }
) {
  const { seatClass, seatNumber } = formatTicketSeatDisplay(
    data.seatLabel,
    data.tier
  );
  const { dateFormatted, timeIST } = formatShowDateTimeIST(data.showTimeIso);
  const serial = formatCollectibleSerial(data.serialNumber);

  // Full page obsidian background
  page.drawRectangle({
    x: 0,
    y: 0,
    width: 720,
    height: 340,
    color: rgb(0.031, 0.039, 0.035),
  });

  // Outer muted gold frame
  page.drawRectangle({
    x: 12,
    y: 12,
    width: 696,
    height: 316,
    color: rgb(0.043, 0.067, 0.055),
    borderColor: rgb(0.663, 0.608, 0.451),
    borderWidth: 1,
  });

  // Left artwork panel (240px)
  page.drawRectangle({
    x: 12,
    y: 12,
    width: 240,
    height: 316,
    color: rgb(0.063, 0.153, 0.11),
  });

  const customBuf = decodeDataUrlBuffer(data.frontArtworkDataUrl);
  if (customBuf) {
    try {
      const normalizedArt = await sharp(customBuf)
        .resize(480, 632, { fit: "cover" })
        .modulate({ brightness: 0.55 })
        .png()
        .toBuffer();
      const artImg = await pdfDoc.embedPng(normalizedArt);
      page.drawImage(artImg, { x: 12, y: 12, width: 240, height: 316 });
    } catch {
      // Fallback to deep forest green panel
    }
  }

  // Left panel typography
  page.drawText(AUTHORITATIVE_PASS_META.organizer, {
    x: 28,
    y: 298,
    size: 9,
    font: fonts.bold,
    color: rgb(0.941, 0.945, 0.914),
  });
  page.drawText("PRESENTS", {
    x: 28,
    y: 285,
    size: 7.5,
    font: fonts.regular,
    color: rgb(0.663, 0.608, 0.451),
  });

  page.drawText(AUTHORITATIVE_PASS_META.eventTitle, {
    x: 28,
    y: 222,
    size: 8.5,
    font: fonts.bold,
    color: rgb(0.663, 0.608, 0.451),
  });
  page.drawText(data.eventTitle.toUpperCase(), {
    x: 28,
    y: 196,
    size: 17,
    font: fonts.bold,
    color: rgb(0.941, 0.945, 0.914),
  });

  page.drawText(`${dateFormatted}`, {
    x: 28,
    y: 158,
    size: 9.5,
    font: fonts.bold,
    color: rgb(0.941, 0.945, 0.914),
  });
  page.drawText(`${timeIST}`, {
    x: 28,
    y: 144,
    size: 9,
    font: fonts.regular,
    color: rgb(0.773, 0.796, 0.784),
  });
  page.drawText(`${AUTHORITATIVE_PASS_META.language} • ${AUTHORITATIVE_PASS_META.format}`, {
    x: 28,
    y: 120,
    size: 8.5,
    font: fonts.bold,
    color: rgb(0.224, 0.784, 0.471),
  });

  page.drawText(serial, {
    x: 28,
    y: 34,
    size: 8.5,
    font: fonts.mono,
    color: rgb(0.773, 0.796, 0.784),
  });
  if (data.isTestTicket) {
    page.drawText("TEST PASS", {
      x: 28,
      y: 22,
      size: 8,
      font: fonts.mono,
      color: rgb(0.98, 0.75, 0.14),
    });
  }

  // Vertical perforation divider
  page.drawLine({
    start: { x: 252, y: 20 },
    end: { x: 252, y: 320 },
    thickness: 1,
    color: rgb(0.663, 0.608, 0.451),
    dashArray: [4, 4],
  });

  // Right structured admission section
  page.drawText("OFFICIAL ADMISSION PASS", {
    x: 272,
    y: 298,
    size: 9,
    font: fonts.bold,
    color: rgb(0.663, 0.608, 0.451),
  });
  page.drawText(data.ticketCode, {
    x: 690 - data.ticketCode.length * 5.8,
    y: 298,
    size: 9.5,
    font: fonts.mono,
    color: rgb(0.224, 0.784, 0.471),
  });

  // Attendee
  page.drawText("ATTENDEE", {
    x: 272,
    y: 266,
    size: 7.5,
    font: fonts.regular,
    color: rgb(0.55, 0.58, 0.56),
  });
  page.drawText(data.holderName, {
    x: 272,
    y: 247,
    size: 16,
    font: fonts.bold,
    color: rgb(0.941, 0.945, 0.914),
  });

  // Venue
  page.drawText("VENUE", {
    x: 272,
    y: 220,
    size: 7.5,
    font: fonts.regular,
    color: rgb(0.55, 0.58, 0.56),
  });
  page.drawText(data.venueName, {
    x: 272,
    y: 205,
    size: 10,
    font: fonts.bold,
    color: rgb(0.941, 0.945, 0.914),
  });

  // Class & Seat
  page.drawText("CLASS", {
    x: 272,
    y: 175,
    size: 7.5,
    font: fonts.regular,
    color: rgb(0.55, 0.58, 0.56),
  });
  page.drawText(seatClass, {
    x: 272,
    y: 158,
    size: 11.5,
    font: fonts.bold,
    color: rgb(0.941, 0.945, 0.914),
  });

  page.drawText("SEAT", {
    x: 410,
    y: 175,
    size: 7.5,
    font: fonts.regular,
    color: rgb(0.55, 0.58, 0.56),
  });
  page.drawText(seatNumber, {
    x: 410,
    y: 154,
    size: 20,
    font: fonts.mono,
    color: rgb(0.224, 0.784, 0.471),
  });

  // Admit & Booking Ref
  page.drawText("ADMIT", {
    x: 272,
    y: 122,
    size: 7.5,
    font: fonts.regular,
    color: rgb(0.55, 0.58, 0.56),
  });
  page.drawText(AUTHORITATIVE_PASS_META.admitLabel, {
    x: 272,
    y: 107,
    size: 10,
    font: fonts.regular,
    color: rgb(0.773, 0.796, 0.784),
  });

  page.drawText("BOOKING REF", {
    x: 410,
    y: 122,
    size: 7.5,
    font: fonts.regular,
    color: rgb(0.55, 0.58, 0.56),
  });
  page.drawText(data.bookingCode, {
    x: 410,
    y: 107,
    size: 10.5,
    font: fonts.mono,
    color: rgb(0.941, 0.945, 0.914),
  });

  // Print-safe QR box on right
  const qrBuffer = await generateDoomsdayQrPng(data.qrPayload, 320);
  const qrImage = await pdfDoc.embedPng(qrBuffer);

  page.drawRectangle({
    x: 536,
    y: 78,
    width: 150,
    height: 150,
    color: rgb(1, 1, 1),
  });
  page.drawImage(qrImage, {
    x: 544,
    y: 86,
    width: 134,
    height: 134,
  });

  page.drawText("ADMISSION QR", {
    x: 575,
    y: 62,
    size: 7.5,
    font: fonts.bold,
    color: rgb(0.663, 0.608, 0.451),
  });

  page.drawText(
    "Present this pass at theatre entry. Single-use cryptographic credential.",
    {
      x: 272,
      y: 28,
      size: 7.5,
      font: fonts.regular,
      color: rgb(0.55, 0.58, 0.56),
    }
  );
}

/**
 * Generates a print-ready landscape cinema admission pass PDF.
 */
export async function generateDoomsdayTicketPdf(
  data: TicketRenderData
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const fonts = {
    bold: await pdfDoc.embedFont(StandardFonts.HelveticaBold),
    regular: await pdfDoc.embedFont(StandardFonts.Helvetica),
    mono: await pdfDoc.embedFont(StandardFonts.CourierBold),
  };
  const page = pdfDoc.addPage([720, 340]);
  await drawPdfPassOnPage(pdfDoc, page, data, fonts);
  return pdfDoc.save();
}

export interface GroupPassRenderData {
  bookingCode: string;
  eventTitle: string;
  venueName: string;
  showTimeIso: string;
  qrPayload: string;
  isTestTicket?: boolean;
  attendees: {
    holderName: string;
    seatLabel: string;
    tier: string;
    status: string;
  }[];
}

async function drawGroupPdfPassOnPage(
  pdfDoc: PDFDocument,
  page: PDFPage,
  data: GroupPassRenderData,
  fonts: {
    bold: Awaited<ReturnType<PDFDocument["embedFont"]>>;
    regular: Awaited<ReturnType<PDFDocument["embedFont"]>>;
    mono: Awaited<ReturnType<PDFDocument["embedFont"]>>;
  }
) {
  const { dateFormatted, timeIST } = formatShowDateTimeIST(data.showTimeIso);

  page.drawRectangle({
    x: 0,
    y: 0,
    width: 720,
    height: 340,
    color: rgb(0.031, 0.039, 0.035),
  });
  page.drawRectangle({
    x: 12,
    y: 12,
    width: 696,
    height: 316,
    color: rgb(0.043, 0.067, 0.055),
    borderColor: rgb(0.663, 0.608, 0.451),
    borderWidth: 1.2,
  });

  page.drawText(`${AUTHORITATIVE_PASS_META.organizer}  //  GROUP ADMISSION PASS`, {
    x: 28,
    y: 300,
    size: 10,
    font: fonts.bold,
    color: rgb(0.663, 0.608, 0.451),
  });
  page.drawText(data.bookingCode, {
    x: 690 - data.bookingCode.length * 6.2,
    y: 300,
    size: 10,
    font: fonts.mono,
    color: rgb(0.224, 0.784, 0.471),
  });

  page.drawText(data.eventTitle.toUpperCase(), {
    x: 28,
    y: 268,
    size: 20,
    font: fonts.bold,
    color: rgb(0.941, 0.945, 0.914),
  });
  page.drawText(`${data.venueName}  ·  ${dateFormatted}  ·  ${timeIST}`, {
    x: 28,
    y: 248,
    size: 9.5,
    font: fonts.regular,
    color: rgb(0.773, 0.796, 0.784),
  });

  page.drawText(`GROUP ATTENDEES (${data.attendees.length})`, {
    x: 28,
    y: 220,
    size: 8.5,
    font: fonts.bold,
    color: rgb(0.663, 0.608, 0.451),
  });

  data.attendees.slice(0, 6).forEach((att, idx) => {
    const disp = formatTicketSeatDisplay(att.seatLabel, att.tier);
    const yPos = 200 - idx * 22;
    page.drawText(
      `${idx + 1}. ${att.holderName}  —  ${disp.seatClass} (${disp.seatNumber})`,
      {
        x: 28,
        y: yPos,
        size: 10,
        font: fonts.regular,
        color: rgb(0.941, 0.945, 0.914),
      }
    );
  });

  const qrBuffer = await generateDoomsdayQrPng(data.qrPayload, 320);
  const qrImage = await pdfDoc.embedPng(qrBuffer);
  page.drawRectangle({
    x: 526,
    y: 84,
    width: 158,
    height: 158,
    color: rgb(1, 1, 1),
  });
  page.drawImage(qrImage, { x: 534, y: 92, width: 142, height: 142 });
  page.drawText("GROUP ENTRY QR", {
    x: 560,
    y: 66,
    size: 8,
    font: fonts.bold,
    color: rgb(0.663, 0.608, 0.451),
  });

  page.drawText(
    `1 paid ticket = 1 admission. Staff will confirm present attendees at entry.${data.isTestTicket ? " [TEST PASS]" : ""}`,
    {
      x: 28,
      y: 28,
      size: 8,
      font: fonts.regular,
      color: rgb(0.55, 0.58, 0.56),
    }
  );
}

export async function generateGroupPassPdf(
  data: GroupPassRenderData
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const fonts = {
    bold: await pdfDoc.embedFont(StandardFonts.HelveticaBold),
    regular: await pdfDoc.embedFont(StandardFonts.Helvetica),
    mono: await pdfDoc.embedFont(StandardFonts.CourierBold),
  };
  const page = pdfDoc.addPage([720, 340]);
  await drawGroupPdfPassOnPage(pdfDoc, page, data, fonts);
  return pdfDoc.save();
}

/**
 * Generates a combined multi-page print-ready PDF with optional Group Pass cover + one pass per attendee.
 */
export async function generateCombinedTicketsPdf(
  items: TicketRenderData[],
  groupData?: GroupPassRenderData | null
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const fonts = {
    bold: await pdfDoc.embedFont(StandardFonts.HelveticaBold),
    regular: await pdfDoc.embedFont(StandardFonts.Helvetica),
    mono: await pdfDoc.embedFont(StandardFonts.CourierBold),
  };
  if (groupData) {
    const groupPage = pdfDoc.addPage([720, 340]);
    await drawGroupPdfPassOnPage(pdfDoc, groupPage, groupData, fonts);
  }
  for (const item of items) {
    const page = pdfDoc.addPage([720, 340]);
    await drawPdfPassOnPage(pdfDoc, page, item, fonts);
  }
  return pdfDoc.save();
}
