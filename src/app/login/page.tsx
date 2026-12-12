"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Phone, Mail } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [tab, setTab] = useState<"PHONE" | "EMAIL">("PHONE");

  const [phone, setPhone] = useState("+91");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSendOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const res = await fetch("/api/auth/otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone }),
    });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) {
      setError(data.error || "Failed to send OTP.");
      return;
    }
    setOtpSent(true);
    if (data.devOtp) setDevOtpHint(data.devOtp);
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const res = await signIn("phone-otp", {
      phone,
      otp,
      redirect: false,
    });
    setLoading(false);
    if (res?.error) {
      setError("Invalid or expired OTP.");
      return;
    }
    router.push("/my-tickets");
    router.refresh();
  }

  async function handleEmailLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const res = await signIn("email-login", {
      email,
      password,
      redirect: false,
    });
    setLoading(false);
    if (res?.error) {
      setError("Invalid email or password.");
      return;
    }
    router.push("/admin");
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="surface-card rounded-xl p-7">
        <h1 className="text-xl font-semibold text-[#F5F5F5]">Sign In</h1>
        <p className="mt-1 text-xs text-[#A3A3A3]">
          Sign in with your mobile number or administrator email.
        </p>

        <div className="mt-5 grid grid-cols-2 gap-2 rounded-lg bg-[#111111] p-1">
          <button
            onClick={() => setTab("PHONE")}
            className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-medium transition ${
              tab === "PHONE"
                ? "bg-[#00B86B] text-[#090909]"
                : "text-[#A3A3A3] hover:text-[#F5F5F5]"
            }`}
          >
            <Phone className="h-3.5 w-3.5" /> Phone OTP
          </button>
          <button
            onClick={() => setTab("EMAIL")}
            className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-medium transition ${
              tab === "EMAIL"
                ? "bg-[#00B86B] text-[#090909]"
                : "text-[#A3A3A3] hover:text-[#F5F5F5]"
            }`}
          >
            <Mail className="h-3.5 w-3.5" /> Email / Admin
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-red-900/60 bg-red-950/30 p-3 text-xs text-red-200">
            {error}
          </div>
        )}

        {tab === "PHONE" ? (
          !otpSent ? (
            <form onSubmit={handleSendOtp} className="mt-5 space-y-4">
              <div>
                <label className="text-xs text-[#A3A3A3]">Mobile Number</label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-[#292929] bg-[#111111] px-4 py-2.5 text-sm text-[#F5F5F5] focus:border-[#00B86B] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="btn-primary w-full rounded-lg py-2.5 text-xs"
              >
                {loading ? "Sending..." : "Send OTP"}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="mt-5 space-y-4">
              {devOtpHint && (
                <div className="rounded-lg border border-[#292929] bg-[#111111] p-3 text-xs font-mono text-[#00B86B]">
                  Dev OTP: <strong>{devOtpHint}</strong>
                </div>
              )}
              <div>
                <label className="text-xs text-[#A3A3A3]">
                  Enter OTP sent to {phone}
                </label>
                <input
                  type="text"
                  required
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  placeholder="6-digit code"
                  className="mt-1.5 w-full rounded-lg border border-[#292929] bg-[#111111] px-4 py-2.5 text-sm text-[#F5F5F5] focus:border-[#00B86B] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="btn-primary w-full rounded-lg py-2.5 text-xs"
              >
                {loading ? "Verifying..." : "Verify & Continue"}
              </button>
            </form>
          )
        ) : (
          <form onSubmit={handleEmailLogin} className="mt-5 space-y-4">
            <div>
              <label className="text-xs text-[#A3A3A3]">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@xyzmultiverse.com"
                className="mt-1.5 w-full rounded-lg border border-[#292929] bg-[#111111] px-4 py-2.5 text-sm text-[#F5F5F5] focus:border-[#00B86B] focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs text-[#A3A3A3]">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#292929] bg-[#111111] px-4 py-2.5 text-sm text-[#F5F5F5] focus:border-[#00B86B] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full rounded-lg py-2.5 text-xs"
            >
              {loading ? "Signing In..." : "Sign In"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
