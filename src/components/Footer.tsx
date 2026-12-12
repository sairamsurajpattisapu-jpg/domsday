import Link from "next/link";
import { BRAND_CONFIG } from "@/config/brand";

export function Footer() {
  return (
    <footer className="border-t border-[#292929] bg-[#090909] text-[#A3A3A3]">
      <div className="mx-auto grid max-w-[1360px] gap-10 px-4 py-14 sm:px-6 md:grid-cols-4">
        <div className="md:col-span-2">
          <div className="text-sm font-semibold tracking-[0.18em] text-[#F5F5F5]">
            {BRAND_CONFIG.name}
          </div>
          <p className="mt-1 text-xs text-[#A3A3A3]">{BRAND_CONFIG.tagline}</p>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-[#A3A3A3]">
            {BRAND_CONFIG.footer.disclaimer}
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-4 text-xs">
            <a
              href={BRAND_CONFIG.instagramUrl}
              target="_blank"
              rel="noreferrer"
              className="text-[#F5F5F5] hover:underline"
            >
              {BRAND_CONFIG.instagramHandle}
            </a>
            <span className="text-[#292929]">·</span>
            <span>{BRAND_CONFIG.supportEmail}</span>
          </div>
        </div>

        <div>
          <h3 className="mb-4 text-xs font-medium uppercase tracking-wider text-[#F5F5F5]">
            Platform
          </h3>
          <ul className="space-y-2.5 text-sm">
            {BRAND_CONFIG.footer.links.platform.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="transition-colors hover:text-[#F5F5F5]"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="mb-4 text-xs font-medium uppercase tracking-wider text-[#F5F5F5]">
            Legal
          </h3>
          <ul className="space-y-2.5 text-sm">
            {BRAND_CONFIG.footer.links.legal.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="transition-colors hover:text-[#F5F5F5]"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="border-t border-[#292929] px-4 py-5 text-center text-xs text-[#A3A3A3]">
        {BRAND_CONFIG.footer.copyright} &middot; {BRAND_CONFIG.location}
      </div>
    </footer>
  );
}
