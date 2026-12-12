"use client";

import { useMemo, useRef, useState } from "react";
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Maximize2,
  Minimize2,
  Map as MapIcon,
} from "lucide-react";
import type { SeatDefinition } from "@/lib/seat-map";
import { getSeatPrice } from "@/lib/seat-map";

interface SeatMap2DProps {
  seats: SeatDefinition[];
  soldSeats: string[];
  lockedSeats: string[];
  blockedSeats?: string[];
  unallocatedSeats?: string[];
  selectedSeats: string[];
  pricing: {
    firstClassPrice?: number;
    secondClassPrice?: number;
    basePrice: number;
    vipPrice: number;
    reclinerPrice: number;
  };
  onSeatToggle: (seat: SeatDefinition) => void;
}

const CELL_W = 36;
const CELL_H = 38;
const SEAT_W = 30;
const SEAT_H = 28;
const MAP_PAD_X = 52;
const MAP_PAD_Y = 44;
const TOTAL_COLS = 31;

export function SeatMap2D({
  seats,
  soldSeats,
  lockedSeats,
  blockedSeats = [],
  unallocatedSeats = [],
  selectedSeats,
  pricing,
  onSeatToggle,
}: SeatMap2DProps) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [fullscreen, setFullscreen] = useState(false);
  const [showMinimap, setShowMinimap] = useState(true);
  const [hoveredSeat, setHoveredSeat] = useState<SeatDefinition | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
    moved: false,
  });

  const pinchRef = useRef<{
    initialDistance: number | null;
    initialZoom: number;
  }>({
    initialDistance: null,
    initialZoom: 1,
  });

  const soldSet = useMemo(() => new Set(soldSeats), [soldSeats]);
  const lockedSet = useMemo(() => new Set(lockedSeats), [lockedSeats]);
  const blockedSet = useMemo(() => new Set(blockedSeats), [blockedSeats]);
  const unallocatedSet = useMemo(
    () => new Set(unallocatedSeats),
    [unallocatedSeats]
  );
  const selectedSet = useMemo(() => new Set(selectedSeats), [selectedSeats]);

  const invalidGeometry = useMemo(
    () =>
      seats.some(
        (s) =>
          !Number.isFinite(s.gridCol) ||
          !Number.isFinite(s.gridRow) ||
          !s.id
      ),
    [seats]
  );

  const maxGridRow = useMemo(
    () => seats.reduce((max, s) => Math.max(max, s.gridRow), 0),
    [seats]
  );

  const rowMarkers = useMemo(() => {
    const seen = new Map<
      string,
      { row: string; gridRow: number; section: string }
    >();
    for (const s of seats) {
      const key = `${s.section}-${s.row}`;
      if (!seen.has(key)) {
        seen.set(key, { row: s.row, gridRow: s.gridRow, section: s.section });
      }
    }
    return Array.from(seen.values());
  }, [seats]);

  const firstScRow = useMemo(() => {
    const sc = seats.find((s) => s.section === "SECOND_CLASS");
    return sc ? sc.gridRow : null;
  }, [seats]);

  if (seats.length === 0) {
    return (
      <div className="rounded-xl border border-[#262c28] bg-[#101311] p-10 text-center text-sm text-[#B0B8B2]">
        Theatre seating layout has not been configured yet.
      </div>
    );
  }

  if (invalidGeometry) {
    return (
      <div className="rounded-xl border border-[#E57373]/40 bg-[#171B18] p-8 text-center text-sm text-[#E57373]">
        Invalid auditorium geometry detected. Please reconfigure the auditorium
        layout.
      </div>
    );
  }

  const svgWidth = MAP_PAD_X * 2 + TOTAL_COLS * CELL_W;
  const svgHeight = MAP_PAD_Y * 2 + (maxGridRow + 1) * CELL_H + 100;

  const fcPrice =
    pricing.firstClassPrice ?? pricing.vipPrice ?? pricing.basePrice;
  const scPrice = pricing.secondClassPrice ?? pricing.basePrice;

  function clampZoom(val: number) {
    return Math.min(2.4, Math.max(0.75, Number(val.toFixed(2))));
  }

  function resetView() {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }

  function fitWidthMode() {
    setZoom(1.35);
    setPan({ x: 0, y: 40 });
  }

  function handleWheel(e: React.WheelEvent<HTMLDivElement>) {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.14 : -0.14;
    setZoom((z) => clampZoom(z + delta));
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      originX: pan.x,
      originY: pan.y,
      moved: false,
    };
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
      dragRef.current.moved = true;
    }
    if (dragRef.current.moved) {
      const bound = 420 * zoom;
      setPan({
        x: Math.max(-bound, Math.min(bound, dragRef.current.originX + dx)),
        y: Math.max(-bound, Math.min(bound, dragRef.current.originY + dy)),
      });
    }
  }

  function handlePointerUp() {
    dragRef.current.active = false;
  }

  function handleTouchStart(e: React.TouchEvent<HTMLDivElement>) {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchRef.current = {
        initialDistance: Math.hypot(dx, dy),
        initialZoom: zoom,
      };
    }
  }

  function handleTouchMove(e: React.TouchEvent<HTMLDivElement>) {
    if (e.touches.length === 2 && pinchRef.current.initialDistance) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const scaleFactor = dist / pinchRef.current.initialDistance;
      setZoom(clampZoom(pinchRef.current.initialZoom * scaleFactor));
    }
  }

  function handleTouchEnd() {
    pinchRef.current.initialDistance = null;
  }

  function handleMinimapClick(e: React.MouseEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    const bound = 420 * zoom;
    setPan({
      x: Math.max(-bound, Math.min(bound, -nx * 520 * zoom)),
      y: Math.max(-bound, Math.min(bound, -ny * 420 * zoom)),
    });
  }

  const screenY = MAP_PAD_Y + (maxGridRow + 1.45) * CELL_H;
  const cx = svgWidth / 2;

  return (
    <div
      className={
        fullscreen
          ? "fixed inset-0 z-50 flex flex-col bg-[#080A09] p-4"
          : "flex flex-col"
      }
    >
      {/* Compact Legend & Zoom Controls Bar */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#262c28] bg-[#101311] px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-4 text-xs text-[#B0B8B2]">
          <span className="flex items-center gap-1.5">
            <span className="h-3.5 w-3.5 rounded-[4px] border border-[#4a554e] bg-[#171B18]" />
            Available
          </span>
          <span className="flex items-center gap-1.5 text-[#F5F5F2]">
            <span className="h-3.5 w-3.5 rounded-[4px] bg-[#39C878]" />
            Selected
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-3.5 w-3.5 rounded-[4px] border border-[#C99B54]/70 bg-[#C99B54]/20" />
            Held
          </span>
          <span className="flex items-center gap-1.5">
            <span className="flex h-3.5 w-3.5 items-center justify-center rounded-[4px] bg-[#303632] text-[9px] text-[#858D87]">
              ×
            </span>
            Sold
          </span>
          <span className="hidden items-center gap-1.5 sm:flex">
            <span className="h-3.5 w-3.5 rounded-[4px] border border-dashed border-[#303632] bg-[#101311]" />
            Blocked
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={resetView}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
              zoom <= 1.05
                ? "bg-[#153D29] text-[#39C878]"
                : "border border-[#262c28] bg-[#171B18] text-[#B0B8B2] hover:text-[#F5F5F2]"
            }`}
          >
            Fit Hall
          </button>
          <button
            type="button"
            onClick={fitWidthMode}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
              zoom > 1.05
                ? "bg-[#153D29] text-[#39C878]"
                : "border border-[#262c28] bg-[#171B18] text-[#B0B8B2] hover:text-[#F5F5F2]"
            }`}
          >
            Detail Zoom
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => clampZoom(z - 0.2))}
            aria-label="Zoom out"
            className="rounded-lg border border-[#262c28] bg-[#171B18] p-1.5 text-[#B0B8B2] hover:text-[#F5F5F2]"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => clampZoom(z + 0.2))}
            aria-label="Zoom in"
            className="rounded-lg border border-[#262c28] bg-[#171B18] p-1.5 text-[#B0B8B2] hover:text-[#F5F5F2]"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={resetView}
            aria-label="Reset view"
            title="Reset view"
            className="rounded-lg border border-[#262c28] bg-[#171B18] p-1.5 text-[#B0B8B2] hover:text-[#F5F5F2]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setShowMinimap((m) => !m)}
            aria-label="Toggle minimap"
            title="Toggle minimap"
            className="hidden rounded-lg border border-[#262c28] bg-[#171B18] p-1.5 text-[#B0B8B2] hover:text-[#F5F5F2] sm:inline-flex"
          >
            <MapIcon className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setFullscreen((f) => !f)}
            aria-label={fullscreen ? "Exit fullscreen map" : "Fullscreen map"}
            className="rounded-lg border border-[#262c28] bg-[#171B18] p-1.5 text-[#B0B8B2] hover:text-[#F5F5F2]"
          >
            {fullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Main SVG Auditorium Viewport */}
      <div
        ref={containerRef}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className={`relative w-full cursor-grab overflow-hidden rounded-xl border border-[#262c28] bg-[#0B0E0C] active:cursor-grabbing touch-none ${
          fullscreen ? "flex-1" : "min-h-[540px] lg:min-h-[640px]"
        }`}
      >
        <div
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: "center center",
          }}
          className="flex h-full w-full items-center justify-center transition-transform duration-75"
        >
          <svg
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            preserveAspectRatio="xMidYMid meet"
            className="block h-auto w-full max-h-[82vh] select-none"
            role="img"
            aria-label={`Sree Leela Mahal auditorium seating map with ${seats.length} seats`}
          >
            <defs>
              <linearGradient id="screenGlow" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#C9CFCC" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#C9CFCC" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* First Class Heading + Divider */}
            <text
              x={MAP_PAD_X}
              y={24}
              fill="#C9CFCC"
              fontSize="12"
              fontWeight="600"
              letterSpacing="2"
            >
              FIRST CLASS &nbsp;·&nbsp; ₹{fcPrice}
            </text>
            <line
              x1={MAP_PAD_X}
              y1={32}
              x2={svgWidth - MAP_PAD_X}
              y2={32}
              stroke="#262c28"
              strokeWidth="1"
            />

            {/* Second Class Heading + Divider */}
            {firstScRow !== null && (
              <g>
                <line
                  x1={MAP_PAD_X}
                  y1={MAP_PAD_Y + firstScRow * CELL_H - 28}
                  x2={svgWidth - MAP_PAD_X}
                  y2={MAP_PAD_Y + firstScRow * CELL_H - 28}
                  stroke="#262c28"
                  strokeWidth="1"
                />
                <text
                  x={MAP_PAD_X}
                  y={MAP_PAD_Y + firstScRow * CELL_H - 12}
                  fill="#C9CFCC"
                  fontSize="12"
                  fontWeight="600"
                  letterSpacing="2"
                >
                  SECOND CLASS &nbsp;·&nbsp; ₹{scPrice}
                </text>
              </g>
            )}

            {/* Left & Right Row Labels */}
            {rowMarkers.map((m) => {
              const y = MAP_PAD_Y + m.gridRow * CELL_H + SEAT_H / 2 + 4;
              return (
                <g key={`${m.section}-${m.row}`}>
                  <text
                    x={22}
                    y={y}
                    fill="#858D87"
                    fontSize="11"
                    fontFamily="monospace"
                    fontWeight="600"
                    textAnchor="middle"
                  >
                    {m.row}
                  </text>
                  <text
                    x={svgWidth - 22}
                    y={y}
                    fill="#858D87"
                    fontSize="11"
                    fontFamily="monospace"
                    fontWeight="600"
                    textAnchor="middle"
                  >
                    {m.row}
                  </text>
                </g>
              );
            })}

            {/* 526 Seats with Cinema Chair Silhouettes */}
            {seats.map((seat) => {
              const x = MAP_PAD_X + seat.gridCol * CELL_W;
              const y = MAP_PAD_Y + seat.gridRow * CELL_H;
              const isSold = soldSet.has(seat.label);
              const isLocked = lockedSet.has(seat.label);
              const isBlocked =
                blockedSet.has(seat.label) || seat.tier === "UNAVAILABLE";
              const isUnallocated = unallocatedSet.has(seat.label);
              const isSelected = selectedSet.has(seat.label);
              const disabled = isSold || isLocked || isBlocked || isUnallocated;

              let fill = "#171B18";
              let stroke = "#4a554e";
              let backFill = "#262e29";
              let textFill = "#F5F5F2";
              let strokeDash: string | undefined;

              if (isSold) {
                fill = "#181B19";
                stroke = "#303632";
                backFill = "#222624";
                textFill = "#5c645f";
              } else if (isLocked) {
                fill = "#2d2312";
                stroke = "#C99B54";
                backFill = "#574321";
                textFill = "#F5D08A";
              } else if (isBlocked || isUnallocated) {
                fill = "#101311";
                stroke = "#262c28";
                backFill = "#171B18";
                textFill = "#4a524d";
                strokeDash = "2 2";
              } else if (isSelected) {
                fill = "#39C878";
                stroke = "#39C878";
                backFill = "#269959";
                textFill = "#080A09";
              }

              const price = getSeatPrice(seat.tier, pricing);

              return (
                <g
                  key={seat.id}
                  role="button"
                  tabIndex={disabled ? -1 : 0}
                  aria-label={`${
                    seat.section === "FIRST_CLASS" ? "First Class" : "Second Class"
                  }, row ${seat.row}, seat ${seat.col}, ${
                    isSold
                      ? "sold"
                      : isLocked
                      ? "held"
                      : isBlocked
                      ? "blocked"
                      : isUnallocated
                      ? "not allocated"
                      : isSelected
                      ? "selected"
                      : "available"
                  }, ${price} rupees`}
                  aria-pressed={isSelected}
                  aria-disabled={disabled}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (disabled || dragRef.current.moved) return;
                    onSeatToggle(seat);
                  }}
                  onKeyDown={(e) => {
                    if (disabled) return;
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSeatToggle(seat);
                    }
                  }}
                  onMouseEnter={() => setHoveredSeat(seat)}
                  onFocus={() => setHoveredSeat(seat)}
                  onMouseLeave={() => setHoveredSeat(null)}
                  className={
                    disabled ? "cursor-not-allowed" : "cursor-pointer"
                  }
                >
                  {/* Seat Cushion Base */}
                  <rect
                    x={x}
                    y={y + 4}
                    width={SEAT_W}
                    height={SEAT_H - 4}
                    rx={5}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={1.25}
                    strokeDasharray={strokeDash}
                  />
                  {/* Subtle Seat Backrest Silhouette */}
                  <rect
                    x={x + 4}
                    y={y}
                    width={SEAT_W - 8}
                    height={5}
                    rx={2.5}
                    fill={backFill}
                  />
                  {/* Readable Seat Number */}
                  <text
                    x={x + SEAT_W / 2}
                    y={y + SEAT_H / 2 + 5.5}
                    fill={textFill}
                    fontSize="11"
                    fontFamily="monospace"
                    fontWeight={isSelected ? "700" : "600"}
                    textAnchor="middle"
                  >
                    {isSold ? "×" : seat.col}
                  </text>
                </g>
              );
            })}

            {/* Perspective Cinema Screen Representation at the BOTTOM */}
            <path
              d={`M ${cx - 320} ${screenY} Q ${cx} ${screenY + 26} ${
                cx + 320
              } ${screenY} L ${cx + 280} ${screenY + 28} Q ${cx} ${
                screenY + 46
              } ${cx - 280} ${screenY + 28} Z`}
              fill="url(#screenGlow)"
            />
            <path
              d={`M ${cx - 320} ${screenY} Q ${cx} ${screenY + 26} ${
                cx + 320
              } ${screenY}`}
              fill="none"
              stroke="#C9CFCC"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <text
              x={cx}
              y={screenY + 44}
              fill="#B0B8B2"
              fontSize="11.5"
              fontWeight="600"
              letterSpacing="3.5"
              textAnchor="middle"
            >
              SCREEN THIS WAY
            </text>
          </svg>
        </div>

        {/* Collapsible Interactive Minimap */}
        {showMinimap && (
          <div className="absolute bottom-3 right-3 hidden overflow-hidden rounded-lg border border-[#262c28] bg-[#080A09]/92 p-1.5 shadow-xl sm:block">
            <svg
              width={136}
              height={96}
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              onClick={handleMinimapClick}
              className="cursor-pointer"
              aria-label="Auditorium minimap"
            >
              {seats.map((s) => (
                <rect
                  key={`mm_${s.id}`}
                  x={MAP_PAD_X + s.gridCol * CELL_W}
                  y={MAP_PAD_Y + s.gridRow * CELL_H}
                  width={20}
                  height={18}
                  rx={3}
                  fill={selectedSet.has(s.label) ? "#39C878" : "#303632"}
                />
              ))}
              {/* Visible Viewport Indicator */}
              <rect
                x={Math.max(0, cx - (svgWidth / (2 * zoom)) - pan.x * 0.6)}
                y={Math.max(
                  0,
                  svgHeight / 2 - svgHeight / (2 * zoom) - pan.y * 0.6
                )}
                width={svgWidth / zoom}
                height={svgHeight / zoom}
                fill="none"
                stroke="#39C878"
                strokeWidth="18"
                strokeOpacity="0.65"
              />
            </svg>
          </div>
        )}
      </div>

      {/* Hover / Focus Seat Inspector */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-[#858D87]">
        <div>
          {hoveredSeat ? (
            <span>
              <strong className="text-[#F5F5F2]">
                {hoveredSeat.displayLabel}
              </strong>{" "}
              ({hoveredSeat.id}) &middot;{" "}
              <strong className="text-[#39C878]">
                ₹{getSeatPrice(hoveredSeat.tier, pricing)}
              </strong>
            </span>
          ) : (
            <span>
              Scroll or pinch to zoom &middot; Drag to pan &middot; Click seats
              to select
            </span>
          )}
        </div>
        <div className="font-mono text-[#B0B8B2]">
          {Math.round(zoom * 100)}% &middot; {seats.length} seats
        </div>
      </div>
    </div>
  );
}
