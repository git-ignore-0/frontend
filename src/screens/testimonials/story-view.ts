// Turns a story into the props of `src/ui/stories`.
import { TESTIMONIALS_COPY } from "@/data/testimonials-copy";
import type { Testimonial, TestimonialImageData } from "@/lib/testimonials";
import type { Locale } from "@/types";
import type { StoryCardProps, StoryPicture } from "@/ui/stories/StoryCard";
import type { StoryDetailsProps } from "@/ui/stories/StoryDetails";

// A function: `$&` in a name is text, not a pattern.
const withName = (text: string, name: string) => text.replace("{name}", () => name);

function storyPicture(image: TestimonialImageData | null): StoryPicture | undefined {
  if (!image) return undefined;
  const files = [...image.variants].sort((a, b) => a.width - b.width);
  return {
    src: files[0]?.url ?? image.url,
    srcSet: files.map(({ url, width }) => `${url} ${width}w`).join(", ") || undefined,
  };
}

/** What the card and the dialog show alike. */
function storyTexts({ type, quote, display_name, role, location }: Testimonial, locale: Locale) {
  const copy = TESTIMONIALS_COPY[locale];
  return {
    tag:
      type === "farmer"
        ? ({ tone: "success", label: copy.tagFarmer } as const)
        : ({ tone: "neutral", label: copy.tagCustomer } as const),
    quote,
    name: display_name,
    byline: `${role} · ${location}`,
  };
}

export function storyCard(story: Testimonial, locale: Locale): Omit<StoryCardProps, "onOpen"> {
  const copy = TESTIMONIALS_COPY[locale];
  return {
    ...storyTexts(story, locale),
    picture: storyPicture(story.image),
    labels: { button: copy.readStory, open: withName(copy.openStory, story.display_name) },
  };
}

export function storyDetails(
  story: Testimonial,
  locale: Locale,
): Omit<StoryDetailsProps, "stacked" | "children"> {
  const picture = storyPicture(story.image);
  const alt = withName(TESTIMONIALS_COPY[locale].imageAlt, story.display_name);
  return { ...storyTexts(story, locale), picture: picture && { ...picture, alt } };
}
