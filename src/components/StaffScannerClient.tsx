"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  Camera,
  CameraOff,
  CheckCircle2,
  ShieldAlert,
  ArrowLeft,
  Search,
  Users,
  Check,
} from "lucide-react";
import type { RuntimeTicket } from "@/lib/store";
import { formatTicketSeatDisplay } from "@/lib/ticket-design";

interface GroupAttendeeItem {
  ticketId: string;
  ticketCode: string;
  holderName: string;
  seatLabel: string;
  seatDisplay: string;
  seatClassDisplay: string;
  status: string;
  usedAt: string | null;
  usedGate: string | null;
}

interface ScanResponse {
  status: string;
  genuine: boolean;
  message: string;
  ticket?: RuntimeTicket;
  group?: {
    bookingId: string;
    bookingCode: string;
    totalAttendees: number;
    admittedCount: number;
    remainingCount: number;
    attendees: GroupAttendeeItem[];
  };
}

const STAFF_ROLES = new Set([
  "ADMIN",
  "ORGANISER",
  "GATE_SUPERVISOR",
  "SCANNER_STAFF",
]);

const GATES = ["Gate 1 — Main", "Gate 2 — Premium", "Gate 3 — Balcony"];

export function StaffScannerClient({ backHref = "/admin" }: { backHref?: string }) {
  const { data: session } = useSession();
  const [gateId, setGateId] = useState(GATES[0]);
  const [manualInput, setManualInput] = useState("");
  const [result, setResult] = useState<ScanResponse | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [scanning, setScanning] = useState(false);
  const [confirmingGroup, setConfirmingGroup] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [recentHistory, setRecentHistory] = useState<
    { time: string; status: string; summary: string; genuine: boolean }[]
  >([]);
  const scannerRef = useRef<{ stop: () => Promise<void> } | null>(null);

  const isStaff = Boolean(
    session?.user?.role && STAFF_ROLES.has(session.user.role)
  );

  async function verifyQrData(qrData: string) {
    if (!qrData.trim()) return;
    setScanning(true);
    try {
      const res = await fetch("/api/admin/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ qrData: qrData.trim(), gateId }),
      });
      const data = (await res.json()) as ScanResponse;
      setResult(data);

      if (data.status === "GROUP_PASS" && data.group) {
        // Pre-select nothing by default so staff explicitly confirms physically present attendees
        setSelectedIds([]);
      }

      setRecentHistory((prev) => [
        {
          time: new Date().toLocaleTimeString("en-IN"),
          status: data.status,
          summary: data.ticket
            ? `${data.ticket.holderName} (${data.ticket.seatLabel})`
            : data.group
            ? `Group ${data.group.bookingCode} (${data.group.remainingCount}/${data.group.totalAttendees} rem)`
            : data.message,
          genuine: Boolean(data.genuine),
        },
        ...prev.slice(0, 9),
      ]);
    } catch {
      setResult({
        status: "NETWORK_ERROR",
        genuine: false,
        message:
          "Network error communicating with verification server. Do not admit without server confirmation or supervisor exception.",
      });
    }
    setScanning(false);
  }

  async function handleConfirmGroupCheckIn() {
    if (!result?.group || selectedIds.length === 0) return;
    setConfirmingGroup(true);
    try {
      const idempotencyKey = `grp_${result.group.bookingId}_${Date.now()}_${selectedIds.join("_")}`;
      const res = await fetch("/api/staff/checkin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: result.group.bookingId,
          ticketIds: selectedIds,
          gateId,
          idempotencyKey,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setResult({
          status: "VALID_ADMISSION",
          genuine: true,
          message: data.message,
        });
        setSelectedIds([]);
        setRecentHistory((prev) => [
          {
            time: new Date().toLocaleTimeString("en-IN"),
            status: "GROUP_ADMITTED",
            summary: data.message,
            genuine: true,
          },
          ...prev.slice(0, 9),
        ]);
      } else {
        setResult({
          status: data.status || "ALREADY_USED",
          genuine: false,
          message: data.message || data.error || "Group check-in failed.",
        });
      }
    } catch {
      setResult({
        status: "NETWORK_ERROR",
        genuine: false,
        message: "Network failure during group admission confirmation.",
      });
    }
    setConfirmingGroup(false);
  }

  async function toggleCamera() {
    if (cameraActive && scannerRef.current) {
      await scannerRef.current.stop().catch(() => {});
      scannerRef.current = null;
      setCameraActive(false);
      return;
    }

    const { Html5Qrcode } = await import("html5-qrcode");
    const html5Qr = new Html5Qrcode("qr-reader-region");
    scannerRef.current = html5Qr;
    setCameraActive(true);

    await html5Qr
      .start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 250, height: 250 } },
        async (decodedText) => {
          await html5Qr.stop().catch(() => {});
          setCameraActive(false);
          verifyQrData(decodedText);
        },
        () => {}
      )
      .catch(() => {
        setCameraActive(false);
      });
  }

  useEffect(() => {
    return () => {
      scannerRef.current?.stop().catch(() => {});
    };
  }, []);

  if (!isStaff) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center text-sm text-[#A3A3A3]">
        Authorized Gate Staff / Admin access required.{" "}
        <Link href="/login" className="text-[#39C878] underline">
          Sign In
        </Link>
      </div>
    );
  }

  const remainingGroupIds =
    result?.group?.attendees
      .filter((a) => a.status === "VALID")
      .map((a) => a.ticketId) || [];

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <div className="mb-5 flex items-center justify-between gap-3">
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 text-xs text-[#A3A3A3] hover:text-[#F5F5F5]"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back
        </Link>
        <select
          value={gateId}
          onChange={(e) => setGateId(e.target.value)}
          aria-label="Select Gate"
          className="rounded-lg border border-[#292929] bg-[#101311] px-3 py-1.5 text-xs text-[#F5F5F2]"
        >
          {GATES.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>
      </div>

      <h1 className="text-2xl font-semibold text-[#F5F5F5]">
        Staff Gate Scanner
      </h1>
      <p className="mt-1 text-xs text-[#A3A3A3]">
        Supports both Group QR Passes and Individual QR Passes with atomic
        single-use enforcement.
      </p>

      <div className="surface-card mt-5 rounded-xl p-5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-[#A3A3A3]">
            Camera QR Reader
          </span>
          <button
            onClick={toggleCamera}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-medium ${
              cameraActive ? "btn-secondary" : "btn-primary"
            }`}
          >
            {cameraActive ? (
              <>
                <CameraOff className="h-4 w-4" /> Stop Camera
              </>
            ) : (
              <>
                <Camera className="h-4 w-4" /> Start Camera
              </>
            )}
          </button>
        </div>

        <div
          id="qr-reader-region"
          className="mt-4 overflow-hidden rounded-lg bg-[#111111]"
        />

        <form
          onSubmit={(e) => {
            e.preventDefault();
            verifyQrData(manualInput);
          }}
          className="mt-5 flex gap-2"
        >
          <input
            type="text"
            value={manualInput}
            onChange={(e) => setManualInput(e.target.value)}
            placeholder="Scan or paste QR token / Ticket Code"
            className="flex-1 rounded-lg border border-[#292929] bg-[#111111] px-4 py-2.5 font-mono text-sm text-[#F5F5F5] placeholder-[#A3A3A3] focus:border-[#39C878] focus:outline-none"
          />
          <button
            type="submit"
            disabled={scanning}
            className="btn-primary inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-xs"
          >
            <Search className="h-4 w-4" />
            Verify
          </button>
        </form>
      </div>

      {/* Scan Result Card */}
      {result && (
        <div
          className={`mt-5 rounded-xl border p-5 ${
            result.genuine
              ? "border-[#39C878] bg-[#10271C]/60"
              : result.status === "ALREADY_USED" ||
                result.status === "GROUP_ALREADY_CHECKED_IN"
              ? "border-amber-700/70 bg-amber-950/35"
              : "border-red-900/60 bg-red-950/30"
          }`}
        >
          <div className="flex items-start gap-3.5">
            {result.genuine ? (
              <CheckCircle2 className="h-7 w-7 shrink-0 text-[#39C878]" />
            ) : (
              <ShieldAlert
                className={`h-7 w-7 shrink-0 ${
                  result.status === "ALREADY_USED" ||
                  result.status === "GROUP_ALREADY_CHECKED_IN"
                    ? "text-amber-400"
                    : "text-red-400"
                }`}
              />
            )}
            <div className="min-w-0 flex-1">
              <div
                className={`font-mono text-xs font-semibold uppercase tracking-wider ${
                  result.genuine
                    ? "text-[#39C878]"
                    : result.status === "ALREADY_USED" ||
                      result.status === "GROUP_ALREADY_CHECKED_IN"
                    ? "text-amber-300"
                    : "text-red-400"
                }`}
              >
                {result.status.replace(/_/g, " ")}
              </div>
              <h2 className="mt-1 text-base font-semibold text-[#F5F5F5]">
                {result.message}
              </h2>

              {/* Individual Ticket Details */}
              {result.ticket && (() => {
                const seatDisp = formatTicketSeatDisplay(
                  result.ticket.seatLabel,
                  result.ticket.tier
                );
                return (
                  <div className="mt-3 grid gap-2 text-xs text-[#C5CBC8] sm:grid-cols-2">
                    <div>
                      <span className="text-[#858D87]">Attendee:</span>{" "}
                      <strong className="text-[#F5F5F2]">
                        {result.ticket.holderName}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[#858D87]">Seat:</span>{" "}
                      <strong className="font-mono text-[#39C878]">
                        {seatDisp.seatNumber}
                      </strong>{" "}
                      ({seatDisp.seatClass})
                    </div>
                    <div>
                      <span className="text-[#858D87]">Ticket Ref:</span>{" "}
                      <span className="font-mono">{result.ticket.ticketCode}</span>
                    </div>
                    {result.ticket.usedAt && (
                      <div>
                        <span className="text-[#858D87]">Checked In:</span>{" "}
                        <span className="font-mono text-[#F5F5F2]">
                          {new Date(result.ticket.usedAt).toLocaleTimeString(
                            "en-IN",
                            { timeZone: "Asia/Kolkata" }
                          )}{" "}
                          ({result.ticket.usedGate || "Gate 1"})
                        </span>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Group Pass Multi-Attendee Confirmation */}
              {result.group && (
                <div className="mt-4 space-y-3 border-t border-[#23332B] pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-medium text-[#F5F5F2]">
                      <Users className="h-3.5 w-3.5 text-[#39C878]" />
                      Booking {result.group.bookingCode} &middot; Admitted:{" "}
                      {result.group.admittedCount} /{" "}
                      {result.group.totalAttendees}
                    </span>
                    {remainingGroupIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedIds(remainingGroupIds)}
                        className="text-xs font-medium text-[#39C878] hover:underline"
                      >
                        Check in all {remainingGroupIds.length} remaining
                      </button>
                    )}
                  </div>

                  <div className="space-y-2">
                    {result.group.attendees.map((att) => {
                      const isRemaining = att.status === "VALID";
                      const isChecked = selectedIds.includes(att.ticketId);
                      return (
                        <label
                          key={att.ticketId}
                          className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs ${
                            isRemaining
                              ? "cursor-pointer border-[#23332B] bg-[#080A09]"
                              : "border-[#292929] bg-[#101311] opacity-60"
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <input
                              type="checkbox"
                              disabled={!isRemaining}
                              checked={isChecked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedIds((prev) => [
                                    ...prev,
                                    att.ticketId,
                                  ]);
                                } else {
                                  setSelectedIds((prev) =>
                                    prev.filter((id) => id !== att.ticketId)
                                  );
                                }
                              }}
                              className="h-4 w-4 rounded accent-[#39C878]"
                            />
                            <div>
                              <p className="font-medium text-[#F0F1E9]">
                                {att.holderName}
                              </p>
                              <p className="text-[11px] text-[#858D87]">
                                {att.seatClassDisplay} &middot; Seat{" "}
                                <span className="font-mono text-[#39C878]">
                                  {att.seatDisplay}
                                </span>
                              </p>
                            </div>
                          </div>
                          <span className="font-mono text-[10px]">
                            {att.status === "USED"
                              ? `ADMITTED (${att.usedGate || "Gate"})`
                              : att.status}
                          </span>
                        </label>
                      );
                    })}
                  </div>

                  {remainingGroupIds.length > 0 && (
                    <button
                      type="button"
                      disabled={confirmingGroup || selectedIds.length === 0}
                      onClick={handleConfirmGroupCheckIn}
                      className="btn-primary flex w-full items-center justify-center gap-2 rounded-lg py-2.5 text-xs font-semibold disabled:opacity-40"
                    >
                      <Check className="h-4 w-4" />
                      {confirmingGroup
                        ? "Admitting..."
                        : `Confirm Check-In (${selectedIds.length} Selected)`}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Recent Scan History */}
      {recentHistory.length > 0 && (
        <div className="surface-card mt-6 rounded-xl p-5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#A3A3A3]">
            Recent Scans ({gateId})
          </h3>
          <div className="mt-3 space-y-2 text-xs">
            {recentHistory.map((h, i) => (
              <div
                key={i}
                className="flex items-center justify-between gap-3 border-b border-[#292929] pb-2 last:border-0 last:pb-0"
              >
                <span className="truncate text-[#C5CBC8]">{h.summary}</span>
                <span
                  className={`shrink-0 font-mono text-[10px] ${
                    h.genuine ? "text-[#39C878]" : "text-amber-300"
                  }`}
                >
                  {h.status} · {h.time}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
