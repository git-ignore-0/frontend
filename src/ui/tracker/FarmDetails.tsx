import { UnstyledButton } from "@mantine/core";
import { FallbackImage } from "../shared/FallbackImage";
import text from "../shared/Text.module.css";
import classes from "./FarmDetails.module.css";
import { MilestoneIcon, type MilestoneIconName } from "./MilestoneIcon";

export type FarmDetailsProps = {
  name: string;
  location: string;
  description: string;
  /** Drawn when the farm has no photo. */
  icon: MilestoneIconName;
  /** The first is the main one. */
  photos: { id: string; thumbnailSrc: string; mainSrc: string; alt: string }[];
  /** One column, for a sheet: a dialog is outside every query container. */
  stacked: boolean;
  labels: {
    about: string;
    photos: string;
    count: string;
    viewPhoto: string;
    /** Accessible name of a thumbnail; `position` starts at 1. */
    photo: (position: number) => string;
  };
  /** Gets the pressed button, to give the focus back to it. */
  onPhoto: (id: string, opener: HTMLButtonElement) => void;
  onPhotoFail: (id: string) => void;
};

/** What the dialog of a farm holds. */
export function FarmDetails({
  name,
  location,
  description,
  icon,
  photos,
  stacked,
  labels,
  onPhoto,
  onPhotoFail,
}: FarmDetailsProps) {
  const main = photos[0];
  // Without a photo there is no button in here: the keyboard needs a stop, to scroll a long text.
  const stop = main ? undefined : { role: "group", "aria-label": name, tabIndex: 0 };
  return (
    <div className={classes.root} data-stacked={stacked || undefined} {...stop}>
      <div className={classes.media}>
        {main ? (
          <UnstyledButton
            className={classes.main}
            aria-label={labels.viewPhoto}
            onClick={(event) => onPhoto(main.id, event.currentTarget)}
          >
            <FallbackImage
              className={classes.picture}
              src={main.mainSrc}
              alt={main.alt}
              onFail={() => onPhotoFail(main.id)}
            />
          </UnstyledButton>
        ) : (
          <MilestoneIcon name={icon} size={72} />
        )}
      </div>
      <div className={classes.content}>
        <h3 className={`${text.title} ${classes.name}`}>{name}</h3>
        {location && <p className={`${text.body} ${text.muted} ${classes.text}`}>📍 {location}</p>}
        {description && (
          <div className={classes.block}>
            <p className={`${text.compactHeading} ${classes.text}`}>{labels.about}</p>
            <p className={`${text.body} ${classes.text} ${classes.description}`}>{description}</p>
          </div>
        )}
        {photos.length > 0 && (
          <section className={classes.block} aria-label={labels.photos}>
            <div className={classes.photosHeading}>
              <span className={text.compactHeading}>{labels.photos}</span>
              <span className={`${text.caption} ${text.muted}`}>{labels.count}</span>
            </div>
            <div className={classes.thumbnails}>
              {photos.map(({ id, thumbnailSrc }, index) => (
                <UnstyledButton
                  key={id}
                  className={classes.thumbnail}
                  aria-label={labels.photo(index + 1)}
                  onClick={(event) => onPhoto(id, event.currentTarget)}
                >
                  <FallbackImage
                    className={classes.picture}
                    src={thumbnailSrc}
                    alt=""
                    loading="lazy"
                    onFail={() => onPhotoFail(id)}
                  />
                </UnstyledButton>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
