import { BRAND_CONFIG } from "@/config/brand";

export default function PrivacyPolicyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
      <h1 className="text-3xl font-semibold text-[#F5F5F5]">Privacy Policy</h1>
      <div className="surface-card mt-8 space-y-4 rounded-xl p-8 text-sm leading-relaxed text-[#A3A3A3]">
        <p>
          <strong className="text-[#F5F5F5]">{BRAND_CONFIG.name}</strong>{" "}
          collects only the contact and booking details required to issue
          digital passes and verify entry at the theatre.
        </p>
      </div>
    </div>
  );
}
