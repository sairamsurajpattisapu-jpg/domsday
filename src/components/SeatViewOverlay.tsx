"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  Box,
  Layers,
  Maximize2,
  Minimize2,
  RotateCcw,
  X,
  ArrowLeft,
  Lock,
} from "lucide-react";
import {
  SREE_LEELA_MAHAL_CONFIG,
  type SeatDefinition,
} from "@/lib/seat-map";
import { SeatPerspective2D } from "@/components/SeatPerspective2D";
import { SeatPovErrorBoundary } from "@/components/SeatPovErrorBoundary";

const SeatPov3D = dynamic(
  () => import("@/components/SeatPov3D").then((m) => m.SeatPov3D),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center bg-[#080A09] text-sm text-[#858D87]">
        Loading interactive 3D auditorium...
      </div>
    ),
  }
);

export type SeatViewMode = "2d" | "3d" | null;

interface SeatViewOverlayProps {
  open: boolean;
  seats: SeatDefinition[];
  focusedSeat: SeatDefinition | null;
  selectedSeats: SeatDefinition[];
  eventTitle: string;
  viewMode: SeatViewMode;
  onSelectMode: (mode: "2d" | "3d") => void;
  autoPreview: boolean;
  onToggleAutoPreview: (next: boolean) => void;
  onFocusSeat: (seat: SeatDefinition) => void;
  onClose: () => void;
  onContinueBooking: () => void;
  locking?: boolean;
  totalPayable: number;
}

export function SeatViewOverlay({
  open,
  seats,
  focusedSeat,
  selectedSeats,
  eventTitle,
  viewMode,
  onSelectMode,
  autoPreview,
  onToggleAutoPreview,
  onFocusSeat,
  onClose,
  onContinueBooking,
  locking = false,
  totalPayable,
}: SeatViewOverlayProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [resetSignal, setResetSignal] = useState(0);
  const [isBrowserFullscreen, setIsBrowserFullscreen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    const onFsChange = () => {
      setIsBrowserFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  if (!open || !focusedSeat) return null;

  async function toggleBrowserFullscreen() {
    try {
      if (!document.fullscreenElement && containerRef.current) {
        await containerRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // Fullscreen API optional on some mobile browsers
    }
  }

  const dist = Math.max(
    2,
    focusedSeat.worldZ - SREE_LEELA_MAHAL_CONFIG.screenZ
  ).toFixed(1);
  const alignment =
    Math.abs(focusedSeat.worldX) < 1.2
      ? "Center"
      : focusedSeat.worldX < 0
      ? "Left"
      : "Right";

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Seat perspective preview for ${focusedSeat.displayLabel}`}
      className="fixed inset-0 z-[9999] flex flex-col bg-[#080A09]/98 backdrop-blur-md"
    >
      {/* TOP BAR */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#262c28] bg-[#101311] px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <span className="truncate font-mono text-xs font-semibold uppercase tracking-wider text-[#F5F5F2] sm:text-sm">
            {eventTitle.toUpperCase()}
          </span>
          <span className="text-[#4b5550]">|</span>
          <span className="truncate font-mono text-xs font-semibold text-[#39C878] sm:text-sm">
            {focusedSeat.displayLabel.toUpperCase()}
          </span>
        </div>

        {/* 2D VIEW | 3D VIEW Toggle */}
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-[#262c28] bg-[#080A09] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => onSelectMode("2d")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition ${
                viewMode === "2d"
                  ? "bg-[#39C878] text-[#080A09]"
                  : "text-[#B0B8B2] hover:text-[#F5F5F2]"
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              2D VIEW
            </button>
            <button
              type="button"
              onClick={() => onSelectMode("3d")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition ${
                viewMode === "3d"
                  ? "bg-[#39C878] text-[#080A09]"
                  : "text-[#B0B8B2] hover:text-[#F5F5F2]"
              }`}
            >
              <Box className="h-3.5 w-3.5" />
              3D VIEW
            </button>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          <label className="hidden cursor-pointer items-center gap-1.5 rounded-lg border border-[#262c28] bg-[#171B18] px-2.5 py-1.5 text-[11px] text-[#B0B8B2] sm:inline-flex">
            <input
              type="checkbox"
              checked={autoPreview}
              onChange={(e) => onToggleAutoPreview(e.target.checked)}
              className="h-3.5 w-3.5 rounded accent-[#39C878]"
            />
            Auto-open on click
          </label>

          {viewMode === "3d" && (
            <button
              type="button"
              onClick={() => setResetSignal((n) => n + 1)}
              aria-label="Reset camera"
              className="inline-flex items-center gap-1 rounded-lg border border-[#262c28] bg-[#171B18] px-2.5 py-1.5 text-xs text-[#B0B8B2] hover:text-[#F5F5F2]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden md:inline">RESET</span>
            </button>
          )}

          <button
            type="button"
            onClick={toggleBrowserFullscreen}
            aria-label={isBrowserFullscreen ? "Exit fullscreen" : "Fullscreen"}
            className="hidden items-center gap-1 rounded-lg border border-[#262c28] bg-[#171B18] px-2.5 py-1.5 text-xs text-[#B0B8B2] hover:text-[#F5F5F2] sm:inline-flex"
          >
            {isBrowserFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="inline-flex items-center gap-1 rounded-lg border border-[#262c28] bg-[#171B18] px-3 py-1.5 text-xs font-medium text-[#F5F5F2] hover:border-[#39C878]/60"
          >
            <X className="h-3.5 w-3.5" />
            <span>CLOSE</span>
          </button>
        </div>
      </header>

      {/* MAIN AREA */}
      <main className="relative flex-1 overflow-hidden">
        {viewMode === null ? (
          <div className="flex h-full w-full flex-col items-center justify-center px-4 text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#39C878]">
              {focusedSeat.displayLabel}
            </p>
            <h2 className="mt-2 text-2xl font-semibold text-[#F5F5F2] sm:text-3xl">
              Choose Your Cinema Perspective
            </h2>
            <p className="mt-2 max-w-md text-sm text-[#B0B8B2]">
              Choose 2D or 3D to explore the view from your selected seat.
            </p>

            <div className="mt-8 grid w-full max-w-2xl gap-4 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => onSelectMode("2d")}
                className="group flex flex-col items-start rounded-2xl border border-[#262c28] bg-[#101311] p-6 text-left transition hover:border-[#39C878]"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#153D29] text-[#39C878]">
                  <Layers className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-[#F5F5F2]">
                  2D CINEMA VIEW
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#858D87]">
                  Fast perspective projection showing screen scale, horizontal
                  angle, and rows ahead. Works on every device.
                </p>
              </button>

              <button
                type="button"
                onClick={() => onSelectMode("3d")}
                className="group flex flex-col items-start rounded-2xl border border-[#262c28] bg-[#101311] p-6 text-left transition hover:border-[#39C878]"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#153D29] text-[#39C878]">
                  <Box className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-[#F5F5F2]">
                  INTERACTIVE 3D CINEMA VIEW
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#858D87]">
                  Explore the 3D auditorium from your exact seat. Drag to look
                  around and scroll to adjust field of view.
                </p>
              </button>
            </div>
          </div>
        ) : viewMode === "2d" ? (
          <SeatPerspective2D
            seats={seats}
            focusedSeat={focusedSeat}
            eventTitle={eventTitle}
          />
        ) : (
          <SeatPovErrorBoundary
            fallbackLabel={`${focusedSeat.displayLabel} (${focusedSeat.id})`}
          >
            <SeatPov3D
              seats={seats}
              focusedSeat={focusedSeat}
              selectedSeats={selectedSeats}
              onSelectSeat={onFocusSeat}
              eventTitle={eventTitle}
              embeddedInOverlay
              externalResetSignal={resetSignal}
              onFallback2D={() => onSelectMode("2d")}
            />
          </SeatPovErrorBoundary>
        )}
      </main>

      {/* BOTTOM BAR */}
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[#262c28] bg-[#101311] px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
        <div className="flex flex-wrap items-center gap-3">
          <div className="text-xs text-[#B0B8B2]">
            <span className="font-semibold text-[#F5F5F2]">
              {focusedSeat.displayLabel}
            </span>{" "}
            <span className="text-[#858D87]">
              &middot; ~{dist}m &middot; {alignment}
            </span>
          </div>

          {selectedSeats.length > 1 && (
            <div className="flex items-center gap-1.5 overflow-x-auto">
              {selectedSeats.map((s) => {
                const isActive = s.id === focusedSeat.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onFocusSeat(s)}
                    className={`rounded-md px-2.5 py-1 font-mono text-xs transition ${
                      isActive
                        ? "bg-[#39C878] font-bold text-[#080A09]"
                        : "border border-[#262c28] bg-[#171B18] text-[#B0B8B2] hover:text-[#F5F5F2]"
                    }`}
                  >
                    {s.row}
                    {s.col}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#262c28] bg-[#171B18] px-3.5 py-2 text-xs font-medium text-[#F5F5F2] hover:border-[#39C878]/60"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Return to Seat Map
          </button>

          {selectedSeats.length > 0 && (
            <button
              type="button"
              disabled={locking}
              onClick={onContinueBooking}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#39C878] px-4 py-2 text-xs font-semibold text-[#080A09] hover:bg-[#2eb86b] disabled:opacity-40"
            >
              <Lock className="h-3.5 w-3.5" />
              {locking
                ? "Reserving..."
                : `Continue Booking (₹${totalPayable})`}
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
