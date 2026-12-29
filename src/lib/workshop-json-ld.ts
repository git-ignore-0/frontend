import { workshopRegistrationUrl } from "@/lib/public-workshop";
import type { PublicWorkshop } from "@/types/workshop";

/** The schema.org Event of a workshop, safe inside a `<script>`. */
export function workshopJsonLd(workshop: PublicWorkshop): string {
  const registration = workshopRegistrationUrl(workshop);
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Event",
    name: workshop.title,
    description: workshop.summary,
    startDate: workshop.start_at,
    endDate: workshop.end_at,
    // schema.org has no status for an event that is over: the dates tell.
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    organizer: {
      "@type": "Organization",
      name: "Natural Farming Vietnam",
      url: "https://naturalfarmingvietnam.com",
    },
    offers: registration
      ? { "@type": "Offer", url: registration, availability: "https://schema.org/InStock" }
      : undefined,
  }).replace(/</g, "\\u003c");
}
