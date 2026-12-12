import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  // Administrator provisioning is deliberately opt-in. Never place a known
  // administrator password in source control; use a one-time secret supplied
  // by the deployment environment or the organiser provisioning workflow.
  const adminEmail = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  if (adminEmail && adminPassword) {
    if (adminPassword.length < 16) {
      throw new Error("SEED_ADMIN_PASSWORD must be at least 16 characters.");
    }
    const passwordHash = await bcrypt.hash(adminPassword, 12);
    await prisma.user.upsert({
      where: { email: adminEmail },
      update: { passwordHash, role: "ADMIN", emailVerified: new Date() },
      create: {
        email: adminEmail,
        name: "Jai Cinema Vizag Admin",
        role: "ADMIN",
        passwordHash,
        emailVerified: new Date(),
      },
    });
  }

  await prisma.venue.upsert({
    where: { id: "venue_sree_leelamahal" },
    update: {},
    create: {
      id: "venue_sree_leelamahal",
      name: "Sree Leelamahal",
      city: "Visakhapatnam, Andhra Pradesh",
      address: "Visakhapatnam, Andhra Pradesh",
    },
  });

  await prisma.event.upsert({
    where: { slug: "avengers-doomsday" },
    update: {
      title: "Avengers: Doomsday",
      subtitle: "Vizag Fan Show · Organized by JAI CINEMA VIZAG",
      category: "Fan Show",
      language: "Telugu",
      releaseDate: new Date("2026-12-20T18:00:00+05:30"),
      status: "COMING_SOON",
      isFeatured: true,
      synopsis:
        "Vizag Fan Show screening of Avengers: Doomsday (Telugu · 2D) organized by JAI CINEMA VIZAG at Sree Leelamahal, Visakhapatnam on Sunday, 20 December 2026 at 06:00 PM IST.",
      tags: ["Telugu", "2D", "Sree Leelamahal", "Visakhapatnam, Andhra Pradesh"],
    },
    create: {
      id: "evt_doomsday",
      slug: "avengers-doomsday",
      title: "Avengers: Doomsday",
      subtitle: "Vizag Fan Show · Organized by JAI CINEMA VIZAG",
      category: "Fan Show",
      language: "Telugu",
      durationMin: 0,
      rating: "TBA",
      releaseDate: new Date("2026-12-20T18:00:00+05:30"),
      status: "COMING_SOON",
      isFeatured: true,
      posterUrl: "",
      bannerUrl: "",
      trailerUrl: null,
      synopsis:
        "Vizag Fan Show screening of Avengers: Doomsday (Telugu · 2D) organized by JAI CINEMA VIZAG at Sree Leelamahal, Visakhapatnam on Sunday, 20 December 2026 at 06:00 PM IST.",
      castJson: [],
      tags: ["Telugu", "2D", "Sree Leelamahal", "Visakhapatnam, Andhra Pradesh"],
    },
  });

  console.log("Seeded Jai Cinema Vizag catalogue. No administrator is created unless SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD are supplied.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
