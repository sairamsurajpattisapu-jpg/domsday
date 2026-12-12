import { BRAND_CONFIG } from "@/config/brand";

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
      <p className="text-xs font-medium uppercase tracking-wider text-[#00B86B]">
        About {BRAND_CONFIG.name}
      </p>
      <h1 className="mt-2 font-display text-4xl text-[#F5F5F5]">
        {BRAND_CONFIG.tagline}
      </h1>
      <p className="mt-2 text-sm text-[#A3A3A3]">{BRAND_CONFIG.location}</p>

      <div className="surface-card mt-8 space-y-4 rounded-xl p-8 text-sm leading-relaxed text-[#A3A3A3]">
        <p>
          <strong className="text-[#F5F5F5]">Jai Cinema Vizag</strong> is a
          Visakhapatnam-based cinema and fan-show experience brand focused on
          bringing movie fans together, organizing special fan screenings, and
          connecting local audiences with memorable theatrical events.
        </p>
      </div>
    </div>
  );
}
