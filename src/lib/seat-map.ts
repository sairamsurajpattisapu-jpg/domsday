export type SeatTier =
  | "FIRST_CLASS"
  | "SECOND_CLASS"
  | "STANDARD"
  | "VIP"
  | "RECLINER"
  | "WHEELCHAIR"
  | "UNAVAILABLE";

export interface SeatDefinition {
  id: string;
  uniqueSeatId: string;
  /** Unique identifier e.g. FC-F-12 or SC-E-08 */
  label: string;
  /** Customer-friendly label e.g. "First Class — F12" */
  displayLabel: string;
  section: "FIRST_CLASS" | "SECOND_CLASS";
  block: "LEFT" | "CENTRE" | "RIGHT";
  row: string;
  rowLabel: string;
  col: number;
  seatNumber: number;
  tier: SeatTier;
  /** Unified 2D horizontal grid column (0..30) */
  gridCol: number;
  /** Unified 2D vertical grid row (0 = rear FC-A, higher = closer to screen) */
  gridRow: number;
  /** Explicit deterministic 2D SVG map coordinates */
  mapX: number;
  mapY: number;
  aisleAfter?: boolean;
  walkwayAfter?: boolean;
  /** Explicit 3D auditorium world coordinates */
  worldX: number;
  worldY: number;
  worldZ: number;
  x: number;
  y: number;
  z: number;
}

export interface AuditoriumConfig {
  name: string;
  screenWidth: number;
  screenHeight: number;
  screenElevation: number;
  screenZ: number;
  seatedEyeHeight: number;
}

export const SREE_LEELA_MAHAL_CONFIG: AuditoriumConfig = {
  name: "Sree Leela Mahal 4K Dolby Atmos",
  screenWidth: 18.0,
  screenHeight: 7.4,
  screenElevation: 3.6,
  screenZ: -12.0,
  seatedEyeHeight: 1.05,
};

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function makeSeat(params: {
  section: "FIRST_CLASS" | "SECOND_CLASS";
  block?: "LEFT" | "CENTRE" | "RIGHT";
  row: string;
  seatNum: number;
  gridCol: number;
  gridRow: number;
  z: number;
  y: number;
  aisleAfter?: boolean;
  walkwayAfter?: boolean;
}): SeatDefinition {
  const prefix = params.section === "FIRST_CLASS" ? "FC" : "SC";
  const sectionName =
    params.section === "FIRST_CLASS" ? "First Class" : "Second Class";
  const id = `${prefix}-${params.row}-${pad2(params.seatNum)}`;
  const worldX = Number(((params.gridCol - 15) * 0.68).toFixed(2));
  const worldY = Number(params.y.toFixed(2));
  const worldZ = Number(params.z.toFixed(2));
  const mapX = 44 + params.gridCol * 28;
  const mapY = 38 + params.gridRow * 30;
  const block =
    params.block ??
    (params.gridCol <= 6 ? "LEFT" : params.gridCol >= 24 ? "RIGHT" : "CENTRE");

  return {
    id,
    uniqueSeatId: id,
    label: id,
    displayLabel: `${sectionName} — ${params.row}${params.seatNum}`,
    section: params.section,
    block,
    row: params.row,
    rowLabel: params.row,
    col: params.seatNum,
    seatNumber: params.seatNum,
    tier: params.section,
    gridCol: params.gridCol,
    gridRow: params.gridRow,
    mapX,
    mapY,
    aisleAfter: params.aisleAfter,
    walkwayAfter: params.walkwayAfter,
    worldX,
    worldY,
    worldZ,
    x: worldX,
    y: worldY,
    z: worldZ,
  };
}

/**
 * Generates the exact 526-seat Sree Leela Mahal 4K Dolby Atmos layout:
 * - First Class (A–P): 395 seats (rear to mid)
 * - Second Class (A–E): 131 seats (mid to front, E nearest screen)
 * Screen sits at the bottom of the 2D map (z = -12.0 in 3D).
 */
export function generateSreeLeelaMahalSeatMap(): SeatDefinition[] {
  const seats: SeatDefinition[] = [];
  let gridRow = 0;

  // Helper: Z & Y from rear (FC-A) toward screen (SC-E)
  const zStart = 16.5;
  const zStep = 1.02;
  const yStart = 6.2;
  const yStep = 0.27;

  const pushStandardFcRow = (
    rowLetter: string,
    walkwayAfter = false
  ) => {
    const z = zStart - gridRow * zStep;
    const y = Math.max(0.3, yStart - gridRow * yStep);

    // Left block: 1..6 at gridCols 1..6
    for (let i = 1; i <= 6; i++) {
      seats.push(
        makeSeat({
          section: "FIRST_CLASS",
          row: rowLetter,
          seatNum: i,
          gridCol: i,
          gridRow,
          z,
          y,
          aisleAfter: i === 6,
        })
      );
    }
    // Centre block: 7..19 at gridCols 9..21
    for (let i = 7; i <= 19; i++) {
      seats.push(
        makeSeat({
          section: "FIRST_CLASS",
          row: rowLetter,
          seatNum: i,
          gridCol: 9 + (i - 7),
          gridRow,
          z,
          y,
          aisleAfter: i === 19,
        })
      );
    }
    // Right block: 20..25 at gridCols 24..29
    for (let i = 20; i <= 25; i++) {
      seats.push(
        makeSeat({
          section: "FIRST_CLASS",
          row: rowLetter,
          seatNum: i,
          gridCol: 24 + (i - 20),
          gridRow,
          z,
          y,
          walkwayAfter: walkwayAfter && i === 25,
        })
      );
    }
    gridRow++;
  };

  // --- FIRST CLASS: ROW A (24 seats: 1..23 continuous + 24 separated right) ---
  {
    const z = zStart - gridRow * zStep;
    const y = yStart - gridRow * yStep;
    for (let i = 1; i <= 23; i++) {
      seats.push(
        makeSeat({
          section: "FIRST_CLASS",
          row: "A",
          seatNum: i,
          gridCol: 1 + (i - 1),
          gridRow,
          z,
          y,
        })
      );
    }
    seats.push(
      makeSeat({
        section: "FIRST_CLASS",
        row: "A",
        seatNum: 24,
        gridCol: 27,
        gridRow,
        z,
        y,
      })
    );
    gridRow++;
  }

  // --- FIRST CLASS: ROWS B..I (8 rows × 25 = 200 seats) ---
  for (const r of ["B", "C", "D", "E", "F", "G", "H", "I"]) {
    pushStandardFcRow(r);
  }

  // --- FIRST CLASS: ROW J (21 seats: 1..4, 5..17, 18..21 + horizontal walkway) ---
  {
    const z = zStart - gridRow * zStep;
    const y = yStart - gridRow * yStep;
    for (let i = 1; i <= 4; i++) {
      seats.push(
        makeSeat({
          section: "FIRST_CLASS",
          row: "J",
          seatNum: i,
          gridCol: 3 + (i - 1),
          gridRow,
          z,
          y,
          aisleAfter: i === 4,
        })
      );
    }
    for (let i = 5; i <= 17; i++) {
      seats.push(
        makeSeat({
          section: "FIRST_CLASS",
          row: "J",
          seatNum: i,
          gridCol: 9 + (i - 5),
          gridRow,
          z,
          y,
          aisleAfter: i === 17,
        })
      );
    }
    for (let i = 18; i <= 21; i++) {
      seats.push(
        makeSeat({
          section: "FIRST_CLASS",
          row: "J",
          seatNum: i,
          gridCol: 24 + (i - 18),
          gridRow,
          z,
          y,
          walkwayAfter: i === 21,
        })
      );
    }
    gridRow += 1.5; // Horizontal walkway after Row J
  }

  // --- FIRST CLASS: ROWS K..N (4 rows × 25 = 100 seats + horizontal walkway) ---
  for (const r of ["K", "L", "M"]) {
    pushStandardFcRow(r);
  }
  pushStandardFcRow("N", true);
  gridRow += 0.5; // Horizontal walkway after Row N

  // --- FIRST CLASS: ROWS O..P (2 rows × 25 = 50 seats + class separation) ---
  pushStandardFcRow("O");
  pushStandardFcRow("P", true);
  gridRow += 1.0; // Separation between First Class and Second Class

  // --- SECOND CLASS: ROWS A..D (4 rows × 29 = 116 seats) ---
  for (const r of ["A", "B", "C", "D"]) {
    const z = zStart - gridRow * zStep;
    const y = Math.max(0.3, yStart - gridRow * yStep);

    // Left block: 1..7 at gridCols 0..6
    for (let i = 1; i <= 7; i++) {
      seats.push(
        makeSeat({
          section: "SECOND_CLASS",
          row: r,
          seatNum: i,
          gridCol: i - 1,
          gridRow,
          z,
          y,
          aisleAfter: i === 7,
        })
      );
    }
    // Centre block: 8..22 at gridCols 8..22
    for (let i = 8; i <= 22; i++) {
      seats.push(
        makeSeat({
          section: "SECOND_CLASS",
          row: r,
          seatNum: i,
          gridCol: i,
          gridRow,
          z,
          y,
          aisleAfter: i === 22,
        })
      );
    }
    // Right block: 23..29 at gridCols 24..30
    for (let i = 23; i <= 29; i++) {
      seats.push(
        makeSeat({
          section: "SECOND_CLASS",
          row: r,
          seatNum: i,
          gridCol: i + 1,
          gridRow,
          z,
          y,
        })
      );
    }
    gridRow++;
  }

  // --- SECOND CLASS: ROW E (15 seats, centre block only, nearest screen) ---
  {
    const z = zStart - gridRow * zStep;
    const y = Math.max(0.3, yStart - gridRow * yStep);
    for (let i = 1; i <= 15; i++) {
      seats.push(
        makeSeat({
          section: "SECOND_CLASS",
          row: "E",
          seatNum: i,
          gridCol: 8 + (i - 1),
          gridRow,
          z,
          y,
        })
      );
    }
  }

  return seats;
}

/** Fallback generic generator for admin custom layouts */
export function generateAuditoriumSeatMap(
  rows = 8,
  cols = 12,
  options?: {
    aisleAfterCol?: number;
  }
): SeatDefinition[] {
  const seats: SeatDefinition[] = [];
  const aisleCol = options?.aisleAfterCol ?? Math.floor(cols / 2);
  const ROW_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

  for (let r = 0; r < rows; r++) {
    const rowLetter = ROW_LETTERS[r] || `R${r + 1}`;
    const z = 10 - r * 1.1;
    const y = (rows - r) * 0.3;

    for (let c = 1; c <= cols; c++) {
      const id = `FC-${rowLetter}-${pad2(c)}`;
      const gridCol = c > aisleCol ? c + 1 : c;
      const worldX = Number(((gridCol - cols / 2) * 0.72).toFixed(2));
      const worldY = Number(y.toFixed(2));
      const worldZ = Number(z.toFixed(2));
      seats.push({
        id,
        uniqueSeatId: id,
        label: id,
        displayLabel: `First Class — ${rowLetter}${c}`,
        section: "FIRST_CLASS",
        block: c <= aisleCol ? "LEFT" : "RIGHT",
        row: rowLetter,
        rowLabel: rowLetter,
        col: c,
        seatNumber: c,
        tier: "FIRST_CLASS",
        gridCol,
        gridRow: r,
        mapX: 44 + gridCol * 28,
        mapY: 38 + r * 30,
        aisleAfter: c === aisleCol,
        worldX,
        worldY,
        worldZ,
        x: worldX,
        y: worldY,
        z: worldZ,
      });
    }
  }
  return seats;
}

export function getSeatPrice(
  tier: SeatTier,
  pricing: {
    firstClassPrice?: number;
    secondClassPrice?: number;
    basePrice: number;
    vipPrice: number;
    reclinerPrice: number;
  }
): number {
  switch (tier) {
    case "FIRST_CLASS":
      return pricing.firstClassPrice ?? pricing.vipPrice ?? pricing.basePrice;
    case "SECOND_CLASS":
      return pricing.secondClassPrice ?? pricing.basePrice;
    case "RECLINER":
      return pricing.reclinerPrice;
    case "VIP":
      return pricing.vipPrice;
    case "WHEELCHAIR":
      return pricing.secondClassPrice ?? pricing.basePrice;
    case "UNAVAILABLE":
      return 0;
    default:
      return pricing.basePrice;
  }
}
