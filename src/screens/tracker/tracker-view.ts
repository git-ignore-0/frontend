// Turns farms and copy into the props of `src/ui/tracker`.
import type { TrackerCopy } from "./tracker-copy";
import {
  interpolate,
  MILESTONES,
  SIGNUP_GOAL,
  trackerImageUrl,
  type FarmImage,
  type trackerStats,
  type TrackerFarmView,
} from "./tracker-model";

export function milestoneItems(copy: TrackerCopy) {
  // Every farm starts at the first milestone, so the legend begins with the second.
  return MILESTONES.slice(1).map(({ key, icon, minimum }) => ({
    icon,
    minimum,
    name: copy.milestones[key].label,
    description: copy.milestones[key].description,
    thresholdLabel: interpolate(copy.thresholdLabel, { count: minimum }),
  }));
}

export function statItems(copy: TrackerCopy, stats: ReturnType<typeof trackerStats> | null) {
  return (["farms", "oneMonth", "sixMonth", "leaders"] as const).map((id) => ({
    id,
    label: copy.stats[id],
    value: stats?.[id],
  }));
}

const progressLabel = (copy: TrackerCopy, farm: TrackerFarmView) =>
  interpolate(copy.progressLabel, {
    name: farm.name,
    count: farm.count,
    percent: Math.round(farm.progress),
  });

export const fieldItem = (copy: TrackerCopy, farm: TrackerFarmView) => ({
  id: farm.id,
  name: farm.name,
  icon: farm.milestone.icon,
  iconSize: farm.iconSize,
  progressLabel: progressLabel(copy, farm),
});

/** How far the next milestone is, or that the farm has reached the highest one. */
function milestoneNote(copy: TrackerCopy, { name, remaining, nextMilestone }: TrackerFarmView) {
  if (!nextMilestone)
    return interpolate(copy.leaderMessage, {
      name,
      milestone: copy.milestones.communityLeader.label,
    });
  const { label, description } = copy.milestones[nextMilestone.key];
  return interpolate(remaining === 1 ? copy.nextMilestoneOne : copy.nextMilestoneMany, {
    remaining,
    name,
    milestone: label,
    description,
  });
}

export function farmCard(copy: TrackerCopy, farm: TrackerFarmView) {
  const { name, location, image, milestone } = farm;
  return {
    name,
    location,
    photo: image ? { src: trackerImageUrl(image, "thumbnail"), alt: image.alt } : undefined,
    milestone: { icon: milestone.icon, label: copy.milestones[milestone.key].label },
    leaderLabel: farm.isLeader ? copy.leaderBadge : undefined,
    sixMonths: {
      value: farm.count,
      goal: interpolate(copy.signupGoal, { count: SIGNUP_GOAL }),
      label: copy.sixMonthSignupLabel,
    },
    oneMonth: { value: farm.oneMonthCount, label: copy.oneMonthSignupLabel },
    progress: {
      percent: Math.round(farm.progress),
      label: progressLabel(copy, farm),
      marks: farm.ticks.map(({ value, reached }) => ({
        value,
        reached,
        at: (value / SIGNUP_GOAL) * 100,
      })),
    },
    note: milestoneNote(copy, farm),
    openLabel: copy.viewFarmer,
    openAriaLabel: interpolate(copy.farmLabel, { name }),
  };
}

/** `images` are the farm's photos that can be shown. */
export function farmDetails(copy: TrackerCopy, farm: TrackerFarmView, images: FarmImage[]) {
  const count = images.length;
  return {
    name: farm.name,
    location: farm.location,
    description: farm.description,
    icon: farm.milestone.icon,
    photos: images.map((image) => ({
      id: image.id,
      thumbnailSrc: trackerImageUrl(image, "thumbnail"),
      mainSrc: trackerImageUrl(image, "primary"),
      alt: image.alt,
    })),
    labels: {
      about: copy.aboutFarmer,
      photos: copy.farmPhotos,
      count: interpolate(count === 1 ? copy.photoCountOne : copy.photoCount, { count }),
      viewPhoto: copy.viewPhoto,
      photo: (index: number) => interpolate(copy.photoLabel, { index, count }),
    },
  };
}
