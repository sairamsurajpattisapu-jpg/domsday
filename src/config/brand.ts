export interface BrandConfig {
  name: string;
  tagline: string;
  location: string;
  domain: string;
  url: string;
  supportEmail: string;
  supportPhone: string;
  instagramHandle: string;
  instagramUrl: string;
  colors: {
    bgPrimary: string;
    bgSecondary: string;
    surface: string;
    elevatedSurface: string;
    textPrimary: string;
    textSecondary: string;
    borderSubtle: string;
    accent: string;
    accentHover: string;
  };
  footer: {
    copyright: string;
    disclaimer: string;
    links: {
      platform: { label: string; href: string }[];
      legal: { label: string; href: string }[];
    };
  };
}

export const BRAND_CONFIG: BrandConfig = {
  name: "JAI CINEMA",
  tagline: "ANSWERS TO YOU ALL",
  location: "Visakhapatnam, Andhra Pradesh, India",
  domain: "jaicinema.in",
  url: process.env.NEXT_PUBLIC_APP_URL || "https://jaicinema.in",
  supportEmail: "concierge@jaicinema.in",
  supportPhone: "+91 98765 43210",
  instagramHandle: "@jaicinemavizag",
  instagramUrl: "https://instagram.com/jaicinemavizag",
  colors: {
    bgPrimary: "#090909",
    bgSecondary: "#111111",
    surface: "#171717",
    elevatedSurface: "#202020",
    textPrimary: "#F5F5F5",
    textSecondary: "#A3A3A3",
    borderSubtle: "#292929",
    accent: "#00B86B",
    accentHover: "#009B59",
  },
  footer: {
    copyright: `© ${new Date().getFullYear()} Jai Cinema Vizag. All rights reserved.`,
    disclaimer:
      "Independent cinema events and fan-screening platform in Visakhapatnam.",
    links: {
      platform: [
        { label: "Movies", href: "/events" },
        { label: "Fan Shows", href: "/fan-shows" },
        { label: "Cinemas", href: "/events#cinemas" },
        { label: "About", href: "/about" },
        { label: "Contact", href: "/contact" },
      ],
      legal: [
        { label: "Terms & Conditions", href: "/terms" },
        { label: "Refund Policy", href: "/refund-policy" },
        { label: "Privacy Policy", href: "/privacy-policy" },
      ],
    },
  },
};
