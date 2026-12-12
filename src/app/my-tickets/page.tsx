"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { Download, Ticket, User, QrCode } from "lucide-react";
import type { RuntimeTicket } from "@/lib/store";
import { formatTicketSeatDisplay } from "@/lib/ticket-design";

export default function MyTicketsPage() {
  const { data: session } = useSession();
  const [tickets, setTickets] = useState<RuntimeTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"ALL" | "VALID" | "USED" | "CANCELLED">(
    "ALL"
  );

  useEffect(() => {
    async function load() {
      const res = await fetch("/api/my-tickets");
      if (res.ok) {
        const data = await res.json();
        setTickets(data.tickets || []);
      }
      setLoading(false);
    }
    load();
  }, []);

  const filtered = tickets.filter((t) =>
    filter === "ALL" ? true : t.status === filter
  );

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-12 sm:px-6">
      <div className="surface-card mb-8 flex flex-col justify-between gap-4 rounded-xl p-6 sm:flex-row sm:items-center">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-[#292929] bg-[#111111]">
            <User className="h-5 w-5 text-[#00B86B]" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-[#F5F5F5]">
              {session?.user?.name || "Account"}
            </h1>
            <p className="text-xs text-[#A3A3A3]">
              {session?.user?.email || session?.user?.phone || "Guest session"}
            </p>
          </div>
        </div>
        <Link href="/events" className="btn-secondary rounded-lg px-4 py-2 text-xs">
          Browse Events
        </Link>
      </div>

      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-lg font-semibold text-[#F5F5F5]">My Tickets</h2>
        <div className="flex flex-wrap gap-2">
          {(["ALL", "VALID", "USED", "CANCELLED"] as const).map((status) => (
            <button
              key={status}
              onClick={() => setFilter(status)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                filter === status
                  ? "bg-[#00B86B] text-[#090909]"
                  : "border border-[#292929] bg-[#171717] text-[#A3A3A3] hover:text-[#F5F5F5]"
              }`}
            >
              {status === "ALL"
                ? "All"
                : status === "VALID"
                ? "Upcoming"
                : status === "USED"
                ? "Redeemed"
                : "Cancelled"}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="text-sm text-[#A3A3A3]">Loading tickets...</div>
      ) : filtered.length === 0 ? (
        <div className="surface-card rounded-xl p-10 text-center">
          <Ticket className="mx-auto h-8 w-8 text-[#A3A3A3]" />
          <p className="mt-3 text-sm text-[#A3A3A3]">
            No tickets found in this category.
          </p>
          <Link
            href="/events"
            className="btn-primary mt-4 inline-block rounded-lg px-5 py-2 text-xs"
          >
            Explore Events
          </Link>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((t) => {
            const seatDisplay = formatTicketSeatDisplay(t.seatLabel, t.tier);
            return (
              <div
                key={t.id}
                className="surface-card flex flex-col justify-between rounded-xl p-5"
              >
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono text-[#A3A3A3]">
                      {t.ticketCode}
                    </span>
                    <span className="text-[#39C878]">
                      {t.status}
                      {t.isTestTicket ? " · TEST" : ""}
                    </span>
                  </div>
                  <h3 className="mt-2 text-base font-semibold text-[#F5F5F5]">
                    {t.eventTitle}
                  </h3>
                  <p className="mt-1 text-xs font-medium text-[#F0F1E9]">
                    Attendee: {t.holderName}
                  </p>
                  <p className="mt-0.5 text-xs text-[#A3A3A3]">
                    {seatDisplay.seatClass} &middot; Seat{" "}
                    <strong className="text-[#39C878]">
                      {seatDisplay.seatNumber}
                    </strong>{" "}
                    &middot; {t.venueName}
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap gap-2 border-t border-[#292929] pt-4">
                  <Link
                    href={`/bookings/${t.bookingId}`}
                    className="btn-primary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    Open Pass
                  </Link>
                  <a
                    href={`/api/tickets/${t.id}/download?format=pdf`}
                    className="btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs"
                  >
                    <Download className="h-3.5 w-3.5" />
                    PDF
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
