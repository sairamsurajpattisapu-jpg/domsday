import crypto from "crypto";

export interface SignedTicketPayload {
  v: 1;
  env?: "dev" | "prod";
  tid: string; // Ticket ID
  tc: string;  // Ticket Code
  bid: string; // Booking ID
  sid: string; // Show ID
  seat: string;
  nonce: string;
  iat: number;
}

function getSigningSecret(): string {
  const secret =
    process.env.TICKET_SIGNING_SECRET ||
    process.env.AUTH_SECRET ||
    "dev-ticket-signing-secret-change-in-production-64bytes-minimum";
  return secret;
}

function computeHmac(data: string): string {
  return crypto
    .createHmac("sha256", getSigningSecret())
    .update(data)
    .digest("hex");
}

/**
 * Signs a ticket payload into a tamper-proof token:
 * `XYZ1.<base64url-payload>.<hmac-sha256-hex>`
 */
export function signTicketPayload(payload: SignedTicketPayload): {
  token: string;
  signature: string;
} {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const signature = computeHmac(`XYZ1.${encoded}`);
  return {
    token: `XYZ1.${encoded}.${signature}`,
    signature,
  };
}

/**
 * Verifies a QR token using timing-safe HMAC comparison.
 * Rejects any forged, modified, or malformed QR codes.
 */
export function verifyTicketToken(token: string): {
  valid: boolean;
  payload?: SignedTicketPayload;
  signature?: string;
  reason?: string;
} {
  try {
    const trimmed = token.trim();
    const parts = trimmed.split(".");
    if (parts.length !== 3 || parts[0] !== "XYZ1") {
      return { valid: false, reason: "Malformed QR token format" };
    }

    const [, encoded, providedSig] = parts;
    const expectedSig = computeHmac(`XYZ1.${encoded}`);

    const a = Buffer.from(providedSig, "hex");
    const b = Buffer.from(expectedSig, "hex");
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { valid: false, reason: "Cryptographic signature mismatch (possible forgery)" };
    }

    const decoded = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as SignedTicketPayload;

    if (!decoded.tid || !decoded.tc || !decoded.sid || !decoded.nonce) {
      return { valid: false, reason: "Incomplete signed payload" };
    }

    return { valid: true, payload: decoded, signature: providedSig };
  } catch {
    return { valid: false, reason: "Invalid QR payload encoding" };
  }
}

export function generateTicketCode(): string {
  const rand = crypto.randomBytes(4).toString("hex").toUpperCase();
  return `XYZ-${rand.slice(0, 4)}-${rand.slice(4, 8)}`;
}

export function generateBookingCode(): string {
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `DOOM-${rand}`;
}

export function generateNonce(): string {
  return crypto.randomBytes(16).toString("hex");
}

/**
 * Generates a compact, high-entropy opaque admission token:
 * `JC2.<type><env>.<entropy>.<shortSig>`
 * where type is `g` (GROUP) or `i` (INDIVIDUAL), and env is `d` (dev) or `p` (prod).
 * Zero PII is embedded in the QR payload.
 */
export function generateOpaqueAdmissionToken(
  env: "dev" | "prod",
  credentialType: "GROUP" | "INDIVIDUAL" = "INDIVIDUAL"
): {
  token: string;
  tokenHash: string;
  signature: string;
} {
  const entropy = crypto.randomBytes(18).toString("base64url");
  const typeChar = credentialType === "GROUP" ? "g" : "i";
  const envChar = env === "dev" ? "d" : "p";
  const body = `JC2.${typeChar}${envChar}.${entropy}`;
  const fullSig = computeHmac(body);
  const shortSig = fullSig.slice(0, 16);
  const token = `${body}.${shortSig}`;
  const tokenHash = hashAdmissionToken(token);
  return { token, tokenHash, signature: fullSig };
}

export function hashAdmissionToken(token: string): string {
  return crypto
    .createHmac("sha256", getSigningSecret())
    .update(`hash:${token.trim()}`)
    .digest("hex");
}

export function verifyOpaqueAdmissionToken(token: string): {
  valid: boolean;
  env?: "dev" | "prod";
  credentialType?: "GROUP" | "INDIVIDUAL";
  tokenHash?: string;
  reason?: string;
} {
  const trimmed = token.trim();
  const parts = trimmed.split(".");
  if (parts.length !== 4 || parts[0] !== "JC2") {
    return { valid: false, reason: "Malformed opaque admission token" };
  }
  const [, kindCode, entropy, providedSig] = parts;
  let credentialType: "GROUP" | "INDIVIDUAL" = "INDIVIDUAL";
  let envCode = kindCode;

  if (kindCode.length === 2 && (kindCode[0] === "g" || kindCode[0] === "i")) {
    credentialType = kindCode[0] === "g" ? "GROUP" : "INDIVIDUAL";
    envCode = kindCode[1];
  }

  if ((envCode !== "d" && envCode !== "p") || !entropy || !providedSig) {
    return { valid: false, reason: "Incomplete admission token" };
  }
  const expectedSig = computeHmac(`JC2.${kindCode}.${entropy}`).slice(0, 16);
  const a = Buffer.from(providedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return {
      valid: false,
      reason: "Cryptographic signature mismatch (possible forgery)",
    };
  }
  return {
    valid: true,
    env: envCode === "d" ? "dev" : "prod",
    credentialType,
    tokenHash: hashAdmissionToken(trimmed),
  };
}
