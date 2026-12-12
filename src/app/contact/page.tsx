import { BRAND_CONFIG } from "@/config/brand";

export default function ContactPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
      <p className="text-xs font-medium uppercase tracking-wider text-[#00B86B]">
        Contact
      </p>
      <h1 className="mt-2 text-3xl font-semibold text-[#F5F5F5]">
        {BRAND_CONFIG.name} Vizag
      </h1>
      <div className="surface-card mt-8 space-y-3 rounded-xl p-8 text-sm text-[#A3A3A3]">
        <p>
          <strong className="text-[#F5F5F5]">Location:</strong>{" "}
          {BRAND_CONFIG.location}
        </p>
        <p>
          <strong className="text-[#F5F5F5]">Email:</strong>{" "}
          <span className="font-mono text-[#F5F5F5]">
            {BRAND_CONFIG.supportEmail}
          </span>
        </p>
        <p>
          <strong className="text-[#F5F5F5]">Instagram:</strong>{" "}
          <a
            href={BRAND_CONFIG.instagramUrl}
            target="_blank"
            rel="noreferrer"
            className="text-[#00B86B] hover:underline"
          >
            {BRAND_CONFIG.instagramHandle}
          </a>
        </p>
      </div>
    </div>
  );
}
