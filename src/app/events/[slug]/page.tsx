import { notFound } from "next/navigation";
import { getEventBySlug } from "@/lib/store";
import { EventDetailClient } from "@/components/EventDetailClient";

export const dynamic = "force-dynamic";

export default async function EventDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { event, shows } = await getEventBySlug(slug);

  if (!event) notFound();

  return <EventDetailClient event={event} shows={shows} />;
}
