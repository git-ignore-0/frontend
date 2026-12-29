"use client";

import { ActionIcon } from "@mantine/core";
import { useCallback, useRef } from "react";
import { CloseIcon, PlusIcon } from "./icons";
import classes from "./PhotoPicker.module.css";

export type PhotoPickerProps = {
  /** Names the group of photos. */
  labelledBy: string;
  files: File[];
  max: number;
  disabled?: boolean;
  addLabel: string;
  /** Before the file's name. */
  removeLabel: string;
  onChange: (files: File[]) => void;
};

function Preview({
  file,
  disabled,
  removeLabel,
  onRemove,
}: {
  file: File;
  disabled?: boolean;
  removeLabel: string;
  onRemove: () => void;
}) {
  // The address lives as long as the element shows this file.
  const show = useCallback(
    (node: HTMLImageElement) => {
      const url = URL.createObjectURL(file);
      node.src = url;
      return () => URL.revokeObjectURL(url);
    },
    [file],
  );
  return (
    <div className={classes.tile}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a local preview of a file that is not uploaded yet */}
      <img ref={show} alt={file.name} />
      <ActionIcon
        className={classes.remove}
        variant="outline"
        size={24}
        aria-label={`${removeLabel} ${file.name}`}
        disabled={disabled}
        onClick={onRemove}
      >
        <CloseIcon size={14} />
      </ActionIcon>
    </div>
  );
}

/** Thumbnails of the chosen photos and a tile to add more, in place of the browser's file field. */
export function PhotoPicker({
  labelledBy,
  files,
  max,
  disabled,
  addLabel,
  removeLabel,
  onChange,
}: PhotoPickerProps) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className={classes.root} role="group" aria-labelledby={labelledBy}>
      {files.map((file, index) => (
        <Preview
          key={`${index}-${file.name}-${file.lastModified}`}
          file={file}
          disabled={disabled}
          removeLabel={removeLabel}
          onRemove={() => onChange(files.filter((_, other) => other !== index))}
        />
      ))}
      {files.length < max && (
        <button
          type="button"
          className={classes.add}
          disabled={disabled}
          onClick={() => input.current?.click()}
        >
          <PlusIcon />
          {addLabel}
        </button>
      )}
      <input
        ref={input}
        type="file"
        hidden
        multiple
        accept="image/jpeg,image/png,image/webp"
        disabled={disabled}
        onChange={(event) => {
          const chosen = [...(event.target.files ?? [])];
          event.target.value = "";
          if (chosen.length) onChange([...files, ...chosen]);
        }}
      />
    </div>
  );
}
