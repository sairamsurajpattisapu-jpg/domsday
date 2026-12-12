import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { getKey, deleteKey, setIfNotExists } from "@/lib/redis";

export type UserRole =
  | "USER"
  | "GATE_SUPERVISOR"
  | "SCANNER_STAFF"
  | "ORGANISER"
  | "ADMIN";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      name?: string | null;
      email?: string | null;
      phone?: string | null;
      role: UserRole;
    };
  }
  interface User {
    role: UserRole;
    phone?: string | null;
  }
}

export const { handlers, signIn, signOut, auth } = NextAuth({
  session: { strategy: "jwt" },
  pages: {
    signIn: "/login",
  },
  providers: [
    Credentials({
      id: "phone-otp",
      name: "Phone OTP",
      credentials: {
        phone: { label: "Phone", type: "text" },
        otp: { label: "OTP", type: "text" },
        name: { label: "Name", type: "text" },
      },
      async authorize(credentials) {
        const phone = String(credentials?.phone || "").trim();
        const otp = String(credentials?.otp || "").trim();
        const name = String(credentials?.name || "").trim();

        if (!phone || !otp) return null;

        // Enforce maximum 5 verification attempts per OTP challenge
        const attemptsKey = `otp_attempts:${phone}`;
        const prevAttempts = Number((await getKey(attemptsKey)) || "0");
        if (prevAttempts >= 5) {
          await deleteKey(`otp:${phone}`);
          return null;
        }

        const otpHash = crypto.createHash("sha256").update(otp).digest("hex");
        const redisOtpHash = await getKey(`otp:${phone}`);

        let verified = false;
        if (redisOtpHash && redisOtpHash === otpHash) {
          verified = true;
          await deleteKey(`otp:${phone}`);
          await deleteKey(attemptsKey);
        } else {
          await deleteKey(attemptsKey);
          await setIfNotExists(attemptsKey, String(prevAttempts + 1), 300);
          try {
            const token = await prisma.otpToken.findFirst({
              where: {
                identifier: phone,
                used: false,
                expiresAt: { gt: new Date() },
              },
              orderBy: { createdAt: "desc" },
            });
            if (token && token.codeHash === otpHash) {
              verified = true;
              await prisma.otpToken.update({
                where: { id: token.id },
                data: { used: true },
              });
            }
          } catch {
            // DB may not be connected in local preview
          }
        }

        if (!verified) return null;

        try {
          let user = await prisma.user.findUnique({ where: { phone } });
          if (!user) {
            user = await prisma.user.create({
              data: {
                phone,
                name: name || `Multiverse Guest ${phone.slice(-4)}`,
                phoneVerified: new Date(),
                role: "USER",
              },
            });
          }
          return {
            id: user.id,
            name: user.name,
            email: user.email,
            phone: user.phone,
            role: user.role as UserRole,
          };
        } catch {
          return {
            id: `phone_${Buffer.from(phone).toString("hex")}`,
            name: name || `Multiverse Guest ${phone.slice(-4)}`,
            phone,
            role: "USER" as UserRole,
          };
        }
      },
    }),
    Credentials({
      id: "email-login",
      name: "Email & Password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const email = String(credentials?.email || "").trim().toLowerCase();
        const password = String(credentials?.password || "");

        if (!email || !password) return null;

        try {
          const user = await prisma.user.findUnique({ where: { email } });
          if (!user || !user.passwordHash) return null;

          const valid = await bcrypt.compare(password, user.passwordHash);
          if (!valid) return null;

          return {
            id: user.id,
            name: user.name,
            email: user.email,
            phone: user.phone,
            role: user.role as UserRole,
          };
        } catch {
          // Local demo fallback only in non-production when DB is unavailable
          if (
            process.env.NODE_ENV !== "production" &&
            email === "admin@xyzmultiverse.com" &&
            password === "DoomsdayAdmin!2026"
          ) {
            return {
              id: "demo-admin-id",
              name: "Organiser Admin",
              email,
              role: "ADMIN" as UserRole,
            };
          }
          return null;
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
        token.phone = user.phone;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = String(token.id || token.sub || "");
        session.user.role = (token.role as UserRole) || "USER";
        session.user.phone = (token.phone as string | null) ?? null;
      }
      return session;
    },
  },
});
