import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const adminPasswordHash = await bcrypt.hash("DoomsdayAdmin!2026", 12);

  await prisma.user.upsert({
    where: { email: "admin@xyzmultiverse.com" },
    update: {},
    create: {
      email: "admin@xyzmultiverse.com",
      name: "Jai Cinema Vizag Admin",
      role: "ADMIN",
      passwordHash: adminPasswordHash,
      emailVerified: new Date(),
    },
  });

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

  console.log("Seeded Jai Cinema Vizag database.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
