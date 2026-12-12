import { z } from "zod";

/**
 * Validates and normalizes individual attendee names across client & server.
 * - Trims leading/trailing whitespace and collapses internal runs of spaces.
 * - Supports Unicode letters (Indian languages), initials, periods, apostrophes, and hyphens.
 * - Rejects empty/whitespace-only values and control characters.
 */
export function normalizeAttendeeName(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

export const ATTENDEE_NAME_MIN = 1;
export const ATTENDEE_NAME_MAX = 80;

export const AttendeeNameSchema = z
  .string()
  .transform((val) => normalizeAttendeeName(val))
  .refine((val) => val.length >= ATTENDEE_NAME_MIN, {
    message: "Attendee full name is required.",
  })
  .refine((val) => val.length <= ATTENDEE_NAME_MAX, {
    message: `Attendee name must be ${ATTENDEE_NAME_MAX} characters or fewer.`,
  })
  .refine((val) => !/[\u0000-\u001F\u007F<>]/.test(val), {
    message: "Attendee name contains invalid characters.",
  });

export const PurchaserPhoneSchema = z
  .string()
  .transform((val) => val.replace(/[\s-]/g, "").trim())
  .refine((val) => /^(\+91)?[6-9]\d{9}$/.test(val), {
    message: "Enter a valid 10-digit Indian mobile number (+91).",
  });

export const PurchaserEmailSchema = z
  .string()
  .trim()
  .email("Enter a valid email address.")
  .max(120)
  .optional()
  .or(z.literal(""));

export const CheckoutAttendeesPayloadSchema = z.object({
  purchaserName: AttendeeNameSchema,
  purchaserPhone: PurchaserPhoneSchema,
  purchaserEmail: PurchaserEmailSchema,
  attendees: z
    .array(
      z.object({
        seatLabel: z.string().min(1).max(32),
        attendeeName: AttendeeNameSchema,
      })
    )
    .min(1)
    .max(6),
});

export function maskPhone(phone: string | null | undefined): string {
  if (!phone) return "Not provided";
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 4) return "••••";
  return `••••••${digits.slice(-4)}`;
}
