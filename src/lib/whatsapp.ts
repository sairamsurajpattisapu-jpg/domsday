/**
 * Official WhatsApp Business Cloud API Adapter (Meta Graph API v21.0)
 * Never uses unofficial browser automation. Fails safely when credentials are missing.
 */

export interface WhatsAppConfigStatus {
  configured: boolean;
  otpConfigured: boolean;
  ticketConfigured: boolean;
  missingEnvVars: string[];
}

export function getWhatsAppConfigStatus(): WhatsAppConfigStatus {
  const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim() || "";
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() || "";
  const otpTemplate = process.env.WHATSAPP_OTP_TEMPLATE_NAME?.trim() || "";
  const ticketTemplate =
    process.env.WHATSAPP_TICKET_TEMPLATE_NAME?.trim() || "";

  const missing: string[] = [];
  if (!token) missing.push("WHATSAPP_ACCESS_TOKEN");
  if (!phoneNumberId) missing.push("WHATSAPP_PHONE_NUMBER_ID");
  if (!otpTemplate) missing.push("WHATSAPP_OTP_TEMPLATE_NAME");
  if (!ticketTemplate) missing.push("WHATSAPP_TICKET_TEMPLATE_NAME");

  return {
    configured: Boolean(token && phoneNumberId),
    otpConfigured: Boolean(token && phoneNumberId && otpTemplate),
    ticketConfigured: Boolean(token && phoneNumberId && ticketTemplate),
    missingEnvVars: missing,
  };
}

function normalizeWhatsAppRecipient(phone: string): string {
  // Meta Cloud API expects digits without leading '+'
  return phone.replace(/\D/g, "");
}

export async function sendWhatsAppOtp(params: {
  phone: string;
  otp: string;
}): Promise<{ ok: boolean; messageId?: string; error?: string }> {
  const status = getWhatsAppConfigStatus();
  if (!status.otpConfigured) {
    return {
      ok: false,
      error: `WhatsApp OTP provider not configured (missing: ${status.missingEnvVars.join(
        ", "
      )}).`,
    };
  }

  const token = process.env.WHATSAPP_ACCESS_TOKEN!;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID!;
  const templateName = process.env.WHATSAPP_OTP_TEMPLATE_NAME!;
  const languageCode = process.env.WHATSAPP_TEMPLATE_LANG || "en_US";

  try {
    const res = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(
        phoneNumberId
      )}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: normalizeWhatsAppRecipient(params.phone),
          type: "template",
          template: {
            name: templateName,
            language: { code: languageCode },
            components: [
              {
                type: "body",
                parameters: [{ type: "text", text: params.otp }],
              },
              {
                type: "button",
                sub_type: "url",
                index: "0",
                parameters: [{ type: "text", text: params.otp }],
              },
            ],
          },
        }),
      }
    );

    const data = (await res.json()) as {
      messages?: { id: string }[];
      error?: { message?: string };
    };

    if (!res.ok) {
      return {
        ok: false,
        error:
          data.error?.message ||
          `WhatsApp API error (${res.status}).`,
      };
    }

    return {
      ok: true,
      messageId: data.messages?.[0]?.id,
    };
  } catch {
    return {
      ok: false,
      error: "Network error communicating with WhatsApp Cloud API.",
    };
  }
}

export async function sendWhatsAppTicketPackage(params: {
  phone: string;
  bookingCode: string;
  eventTitle: string;
  ticketCount: number;
  categoriesSummary: string;
  passUrl: string;
}): Promise<{ ok: boolean; messageId?: string; error?: string }> {
  const status = getWhatsAppConfigStatus();
  if (!status.ticketConfigured) {
    return {
      ok: false,
      error: `WhatsApp ticket delivery not configured (missing: ${status.missingEnvVars.join(
        ", "
      )}).`,
    };
  }

  const token = process.env.WHATSAPP_ACCESS_TOKEN!;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID!;
  const templateName = process.env.WHATSAPP_TICKET_TEMPLATE_NAME!;
  const languageCode = process.env.WHATSAPP_TEMPLATE_LANG || "en_US";

  try {
    const res = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(
        phoneNumberId
      )}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: normalizeWhatsAppRecipient(params.phone),
          type: "template",
          template: {
            name: templateName,
            language: { code: languageCode },
            components: [
              {
                type: "body",
                parameters: [
                  { type: "text", text: params.eventTitle },
                  { type: "text", text: params.bookingCode },
                  { type: "text", text: String(params.ticketCount) },
                  { type: "text", text: params.categoriesSummary },
                  { type: "text", text: params.passUrl },
                ],
              },
            ],
          },
        }),
      }
    );

    const data = (await res.json()) as {
      messages?: { id: string }[];
      error?: { message?: string };
    };

    if (!res.ok) {
      return {
        ok: false,
        error:
          data.error?.message ||
          `WhatsApp ticket dispatch failed (${res.status}).`,
      };
    }

    return {
      ok: true,
      messageId: data.messages?.[0]?.id,
    };
  } catch {
    return {
      ok: false,
      error: "Network error dispatching WhatsApp ticket package.",
    };
  }
}
