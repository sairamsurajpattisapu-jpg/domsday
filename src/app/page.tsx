import { listEvents, listPromotions, listAllShows } from "@/lib/store";
import { HomeClient } from "@/components/HomeClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [events, promotions, shows] = await Promise.all([
    listEvents(),
    listPromotions(),
    listAllShows(true),
  ]);

  const featured = events.find((e) => e.isFeatured) || events[0] || null;
  const nowShowing = events.filter((e) => e.status === "NOW_SHOWING");
  const comingSoon = events.filter((e) => e.status === "COMING_SOON");
  const featuredShows = featured
    ? shows.filter((s) => s.eventId === featured.id)
    : [];

  return (
    <HomeClient
      featured={featured}
      featuredShowId={featuredShows.length === 1 ? featuredShows[0].id : null}
      nowShowing={nowShowing}
      comingSoon={comingSoon}
      promotions={promotions}
    />
  );
}
