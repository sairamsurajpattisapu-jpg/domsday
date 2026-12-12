"use client";

import { useMemo } from "react";
import {
  SREE_LEELA_MAHAL_CONFIG,
  type SeatDefinition,
} from "@/lib/seat-map";

interface SeatPerspective2DProps {
  seats: SeatDefinition[];
  focusedSeat: SeatDefinition;
  eventTitle: string;
}

interface ProjectedPoint {
  x: number;
  y: number;
  visible: boolean;
}

/**
 * Projects a 3D auditorium world point (wx, wy, wz) into a 1200x680 SVG viewport
 * using pinhole perspective projection from the selected seat's eye position.
 * Camera faces -Z (toward the cinema screen at SREE_LEELA_MAHAL_CONFIG.screenZ).
 */
function projectPoint(
  wx: number,
  wy: number,
  wz: number,
  camX: number,
  camY: number,
  camZ: number
): ProjectedPoint {
  const vw = 1200;
  const vh = 680;
  // ~62 deg vertical / ~92 deg horizontal natural cinema FOV
  const focal = 680;

  // Camera looks toward -Z, so depth in front of viewer is (camZ - wz)
  const dz = camZ - wz;
  if (dz <= 0.35) {
    return { x: vw / 2, y: vh / 2, visible: false };
  }

  const dx = wx - camX;
  const dy = wy - camY;

  // Slight upward/downward pitch bias toward screen center
  const pitchOffset = 22;

  const px = vw / 2 + (dx / dz) * focal;
  const py = vh / 2 - (dy / dz) * focal + pitchOffset;

  return { x: px, y: py, visible: true };
}

export function SeatPerspective2D({
  seats,
  focusedSeat,
  eventTitle,
}: SeatPerspective2DProps) {
  const camX = focusedSeat.worldX;
  const camY = focusedSeat.worldY + SREE_LEELA_MAHAL_CONFIG.seatedEyeHeight + 0.15;
  const camZ = focusedSeat.worldZ;

  const projection = useMemo(() => {
    const halfW = SREE_LEELA_MAHAL_CONFIG.screenWidth / 2;
    const halfH = SREE_LEELA_MAHAL_CONFIG.screenHeight / 2;
    const scrY = SREE_LEELA_MAHAL_CONFIG.screenElevation;
    const scrZ = SREE_LEELA_MAHAL_CONFIG.screenZ;

    const tl = projectPoint(-halfW, scrY + halfH, scrZ, camX, camY, camZ);
    const tr = projectPoint(halfW, scrY + halfH, scrZ, camX, camY, camZ);
    const br = projectPoint(halfW, scrY - halfH, scrZ, camX, camY, camZ);
    const bl = projectPoint(-halfW, scrY - halfH, scrZ, camX, camY, camZ);

    // Side & ceiling architectural lines
    const wallW = 14.0;
    const ceilY = 10.5;
    const floorNearY = Math.max(0, focusedSeat.worldY - 0.1);
    const farTL = projectPoint(-wallW, ceilY, scrZ, camX, camY, camZ);
    const farTR = projectPoint(wallW, ceilY, scrZ, camX, camY, camZ);
    const farBL = projectPoint(-wallW, 0.2, scrZ, camX, camY, camZ);
    const farBR = projectPoint(wallW, 0.2, scrZ, camX, camY, camZ);

    // Project visible rows ahead of the focused seat
    const rowsAhead = seats
      .filter(
        (s) =>
          s.tier !== "UNAVAILABLE" &&
          s.worldZ < camZ - 0.6 &&
          s.worldZ > scrZ + 1.5
      )
      .map((s) => {
        const p = projectPoint(s.worldX, s.worldY + 0.52, s.worldZ, camX, camY, camZ);
        const depth = camZ - s.worldZ;
        const sizeScale = Math.max(0.25, Math.min(1.6, 8.5 / Math.max(1.5, depth)));
        return {
          id: s.id,
          x: p.x,
          y: p.y,
          w: 22 * sizeScale,
          h: 16 * sizeScale,
          visible: p.visible && p.x > -80 && p.x < 1280 && p.y > 120 && p.y < 700,
          depth,
          section: s.section,
        };
      })
      .filter((s) => s.visible)
      .sort((a, b) => b.depth - a.depth); // Painter's algorithm: far rows first

    const distToScreen = Math.max(2, camZ - scrZ);
    const horizAngleDeg = Math.round(
      (Math.atan2(Math.abs(camX), distToScreen) * 180) / Math.PI
    );
    const alignment =
      Math.abs(camX) < 1.2
        ? "Centered"
        : camX < 0
        ? `Left Wing (${horizAngleDeg}° off-center)`
        : `Right Wing (${horizAngleDeg}° off-center)`;

    return {
      screenPoints: `${tl.x.toFixed(1)},${tl.y.toFixed(1)} ${tr.x.toFixed(
        1
      )},${tr.y.toFixed(1)} ${br.x.toFixed(1)},${br.y.toFixed(1)} ${bl.x.toFixed(
        1
      )},${bl.y.toFixed(1)}`,
      tl,
      tr,
      br,
      bl,
      farTL,
      farTR,
      farBL,
      farBR,
      floorNearY,
      rowsAhead,
      distToScreen: distToScreen.toFixed(1),
      alignment,
    };
  }, [camX, camY, camZ, focusedSeat.worldY, seats]);

  const screenCenterX =
    (projection.tl.x + projection.tr.x + projection.br.x + projection.bl.x) / 4;
  const screenCenterY =
    (projection.tl.y + projection.tr.y + projection.br.y + projection.bl.y) / 4;
  const screenPixelWidth = Math.max(80, projection.tr.x - projection.tl.x);
  const titleFontSize = Math.max(14, Math.min(44, screenPixelWidth * 0.065));

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-[#060807]">
      <svg
        viewBox="0 0 1200 680"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full select-none"
        role="img"
        aria-label={`Illustrative 2D cinema perspective from ${focusedSeat.displayLabel}`}
      >
        <defs>
          <radialGradient id="auditoriumAmb" cx="50%" cy="42%" r="68%">
            <stop offset="0%" stopColor="#16281E" stopOpacity="0.48" />
            <stop offset="60%" stopColor="#0A0E0C" stopOpacity="0.92" />
            <stop offset="100%" stopColor="#050706" stopOpacity="1" />
          </radialGradient>
          <linearGradient id="screenSurface" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#1B3C2B" />
            <stop offset="55%" stopColor="#0D1914" />
            <stop offset="100%" stopColor="#070A09" />
          </linearGradient>
          <filter id="screenHalo" x="-15%" y="-15%" width="130%" height="130%">
            <feGaussianBlur stdDeviation="14" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Auditorium Backdrop */}
        <rect width="1200" height="680" fill="url(#auditoriumAmb)" />

        {/* Architectural Wall & Ceiling Perspective Lines */}
        <line
          x1="0"
          y1="0"
          x2={projection.farTL.x}
          y2={projection.farTL.y}
          stroke="#1C2520"
          strokeWidth="1.5"
        />
        <line
          x1="1200"
          y1="0"
          x2={projection.farTR.x}
          y2={projection.farTR.y}
          stroke="#1C2520"
          strokeWidth="1.5"
        />
        <line
          x1="0"
          y1="680"
          x2={projection.farBL.x}
          y2={projection.farBL.y}
          stroke="#1A221E"
          strokeWidth="1.5"
        />
        <line
          x1="1200"
          y1="680"
          x2={projection.farBR.x}
          y2={projection.farBR.y}
          stroke="#1A221E"
          strokeWidth="1.5"
        />

        {/* Far Proscenium Wall */}
        <polygon
          points={`${projection.farTL.x},${projection.farTL.y} ${projection.farTR.x},${projection.farTR.y} ${projection.farBR.x},${projection.farBR.y} ${projection.farBL.x},${projection.farBL.y}`}
          fill="#090D0B"
          stroke="#1E2923"
          strokeWidth="1.5"
        />

        {/* Projected Cinema Screen */}
        <polygon
          points={projection.screenPoints}
          fill="url(#screenSurface)"
          stroke="#C5CBC8"
          strokeOpacity="0.45"
          strokeWidth="2.5"
          filter="url(#screenHalo)"
        />

        {/* Screen Content (scaled to projected screen center & width) */}
        <text
          x={screenCenterX}
          y={screenCenterY - titleFontSize * 0.9}
          textAnchor="middle"
          fill="#A99B73"
          fontSize={Math.max(9, titleFontSize * 0.34)}
          fontWeight="600"
          letterSpacing="3"
        >
          JAI CINEMA PRESENTS
        </text>
        <text
          x={screenCenterX}
          y={screenCenterY + titleFontSize * 0.15}
          textAnchor="middle"
          fill="#F5F5F2"
          fontFamily="Georgia, serif"
          fontSize={titleFontSize}
          fontWeight="700"
        >
          {eventTitle.toUpperCase()}
        </text>
        <text
          x={screenCenterX}
          y={screenCenterY + titleFontSize * 0.95}
          textAnchor="middle"
          fill="#39C878"
          fontSize={Math.max(9, titleFontSize * 0.32)}
          fontWeight="600"
          letterSpacing="2"
        >
          VIZAG FAN SHOW · TELUGU 2D
        </text>

        {/* Rows of Seats Ahead (Painter's order) */}
        {projection.rowsAhead.map((chair) => (
          <g key={chair.id} opacity={Math.max(0.35, 1 - chair.depth / 34)}>
            <rect
              x={chair.x - chair.w / 2}
              y={chair.y - chair.h / 2}
              width={chair.w}
              height={chair.h}
              rx={Math.max(2, chair.w * 0.16)}
              fill={chair.section === "FIRST_CLASS" ? "#161B18" : "#131715"}
              stroke="#2C3530"
              strokeWidth="1"
            />
          </g>
        ))}

        {/* Bottom Vignette */}
        <rect
          x="0"
          y="580"
          width="1200"
          height="100"
          fill="url(#auditoriumAmb)"
          opacity="0.7"
        />
      </svg>

      {/* Perspective Telemetry Pill */}
      <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap items-center gap-2 rounded-lg border border-[#262c28] bg-[#080A09]/85 px-3 py-1.5 text-[11px] text-[#C5CBC8] backdrop-blur">
        <span>
          Est. Distance:{" "}
          <strong className="font-mono text-[#F5F5F2]">
            ~{projection.distToScreen} m
          </strong>
        </span>
        <span className="text-[#4b5550]">|</span>
        <span>{projection.alignment}</span>
        <span className="text-[#4b5550]">|</span>
        <span className="text-[#858D87]">
          Illustrative perspective (unverified venue dimensions)
        </span>
      </div>
    </div>
  );
}
