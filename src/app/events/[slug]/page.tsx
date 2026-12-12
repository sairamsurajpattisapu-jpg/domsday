import { readCatalog } from "@/lib/availability";
import { DemoNotice } from "@/components/DemoNotice";
import { previewEvent } from "@/lib/store";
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
  const data = await readCatalog(() => getEventBySlug(slug));
  if (!data) {
    return (
      <>
        <DemoNotice />
        {slug === previewEvent.slug && <EventDetailClient event={previewEvent} shows={[]} />}
      </>
    );
  }
  const { event, shows } = data;

  if (!event) notFound();

  return <EventDetailClient event={event} shows={shows} />;
}
