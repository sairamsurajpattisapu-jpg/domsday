import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { z } from "zod";
import {
  checkRateLimit,
  deleteKey,
  getKey,
  setIfNotExists,
} from "@/lib/redis";
import { prisma } from "@/lib/prisma";
import { getWhatsAppConfigStatus, sendWhatsAppOtp } from "@/lib/whatsapp";

const OtpRequestSchema = z.object({
  phone: z.string().min(8).max(20),
});

function normalizeE164Phone(raw: string): string | null {
  const cleaned = raw.replace(/[\s()-]/g, "").trim();
  if (/^[6-9]\d{9}$/.test(cleaned)) {
    return `+91${cleaned}`;
  }
  if (/^\+[1-9]\d{7,14}$/.test(cleaned)) {
    return cleaned;
  }
  return null;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = OtpRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Enter a valid mobile number in E.164 format (e.g. +919876543210)." },
        { status: 400 }
      );
    }

    const phone = normalizeE164Phone(parsed.data.phone);
    if (!phone) {
      return NextResponse.json(
        { error: "Enter a valid Indian (+91) or international E.164 mobile number." },
        { status: 400 }
      );
    }

    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";

    // 60-second resend cooldown per mobile number
    const cooldownKey = `otp_cooldown:${phone}`;
    const inCooldown = await getKey(cooldownKey);
    if (inCooldown) {
      return NextResponse.json(
        { error: "Please wait 60 seconds before requesting another OTP." },
        { status: 429 }
      );
    }

    // Per-number and per-IP rate limiting
    const rlPhone = await checkRateLimit(`otp_phone:${phone}`, 5, 600);
    const rlIp = await checkRateLimit(`otp_ip:${ip}`, 15, 600);
    if (!rlPhone.allowed || !rlIp.allowed) {
      return NextResponse.json(
        { error: "Too many OTP requests. Please try again in a few minutes." },
        { status: 429 }
      );
    }

    const otp = String(crypto.randomInt(100000, 999999));
    const codeHash = crypto.createHash("sha256").update(otp).digest("hex");

    const waStatus = getWhatsAppConfigStatus();
    if (waStatus.otpConfigured) {
      const sent = await sendWhatsAppOtp({ phone, otp });
      if (!sent.ok) {
        return NextResponse.json(
          {
            error:
              sent.error ||
              "WhatsApp OTP delivery failed. Please verify provider configuration.",
          },
          { status: 502 }
        );
      }
    } else if (process.env.NODE_ENV === "production") {
      return NextResponse.json(
        {
          error: `WhatsApp OTP provider is not configured (${waStatus.missingEnvVars.join(
            ", "
          )}).`,
          missingEnvVars: waStatus.missingEnvVars,
        },
        { status: 503 }
      );
    }

    // Store only SHA-256 hashed OTP (5-minute expiry) and reset attempt counter
    await deleteKey(`otp:${phone}`);
    await deleteKey(`otp_attempts:${phone}`);
    await setIfNotExists(`otp:${phone}`, codeHash, 300);
    await setIfNotExists(cooldownKey, "1", 60);

    try {
      await prisma.otpToken.create({
        data: {
          identifier: phone,
          codeHash,
          expiresAt: new Date(Date.now() + 5 * 60 * 1000),
        },
      });
    } catch {
      // DB optional in local preview
    }

    return NextResponse.json({
      ok: true,
      channel: waStatus.otpConfigured ? "WHATSAPP" : "DEV_PREVIEW",
      whatsappConfigured: waStatus.otpConfigured,
      message: waStatus.otpConfigured
        ? "OTP sent via WhatsApp."
        : "WhatsApp credentials not set in .env; non-production OTP preview active.",
      // Never exposed in production; never logged
      ...(process.env.NODE_ENV !== "production" && !waStatus.otpConfigured
        ? { devOtp: otp }
        : {}),
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to generate OTP." },
      { status: 500 }
    );
  }
}
