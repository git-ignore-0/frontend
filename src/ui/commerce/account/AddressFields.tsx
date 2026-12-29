// The fields of an address: Figma "Shipping address form" (149:5295) and Checkout 289:16733.
import { Select, TextInput, type ComboboxItem, type SelectProps } from "@mantine/core";
import type { KeyboardEvent, SyntheticEvent } from "react";
import { searchText } from "@/lib/search-text";
import { ErrorText } from "../../shared/ErrorText";
import fields from "../../shared/Fields.module.css";
import { ChevronIcon } from "../../shared/icons";
import { RetryActionIcon } from "../../shared/RetryActionIcon";
import classes from "./AddressFields.module.css";

export type AddressFormValue = { provinceCode: string; wardCode: string; address: string };

type Area = { code: string; name: string };

export type AddressFieldsProps = {
  value: AddressFormValue;
  provinces: Area[];
  /** The wards of the chosen province. */
  wards: Area[];
  labels: {
    province: string;
    provincePlaceholder: string;
    ward: string;
    wardPlaceholder: string;
    /** In the ward field until a province of the list is chosen. */
    provinceFirst: string;
    address: string;
    addressPlaceholder: string;
    /** In the province field while the areas load. */
    loadingAreas: string;
    areasError: string;
    retryAreas: string;
    /** In a list when no option matches the typed text. */
    noMatch: string;
  };
  /** The fields to mark as invalid. */
  errors?: Partial<Record<keyof AddressFormValue, boolean>>;
  /** The areas are loading, or could not be loaded. */
  areasLoading?: boolean;
  areasError?: boolean;
  /** Nothing can be changed. */
  disabled?: boolean;
  onChange: (change: Partial<AddressFormValue>) => void;
  onRetryAreas: () => void;
};

const toOptions = (areas: Area[]) => areas.map(({ code, name }) => ({ value: code, label: name }));

const matchOptions: SelectProps["filter"] = ({ options, search }) => {
  const wanted = searchText(search);
  // The options are never grouped.
  return (options as ComboboxItem[]).filter(({ label }) => searchText(label).includes(wanted));
};

type AreaSelectProps = {
  name: string;
  label: string;
  placeholder: string;
  noMatch: string;
  areas: Area[];
  value: string;
  disabled: boolean;
  error?: boolean;
  onChange: (code: string) => void;
};

function AreaSelect({ areas, value, noMatch, onChange, ...field }: AreaSelectProps) {
  const chosen = areas.find(({ code }) => code === value)?.name;
  // Typing replaces the chosen name instead of adding to it.
  const selectChosen = ({ currentTarget }: SyntheticEvent<HTMLInputElement>) => {
    if (currentTarget.value === chosen) currentTarget.select();
  };
  return (
    <Select
      {...field}
      required
      withAsterisk={false}
      data={toOptions(areas)}
      // Mantine keeps showing the name of an option that has left the list.
      value={chosen ? value : null}
      onChange={(code) => {
        if (code) onChange(code);
      }}
      allowDeselect={false}
      searchable
      filter={matchOptions}
      selectFirstOptionOnChange
      nothingFoundMessage={noMatch}
      rightSection={<ChevronIcon direction="down" />}
      rightSectionPointerEvents="none"
      onFocus={selectChosen}
      onClick={selectChosen}
    />
  );
}

/** Enter in a list only chooses. It must not save the form, for example after text with no match. */
function keepEnter(event: KeyboardEvent) {
  if (event.key === "Enter") event.preventDefault();
}

/** Two lists and a line of text, for a parent that spaces its children. */
export function AddressFields({
  value,
  provinces,
  wards,
  labels,
  errors = {},
  areasLoading = false,
  areasError = false,
  disabled = false,
  onChange,
  onRetryAreas,
}: AddressFieldsProps) {
  const locked = disabled || areasLoading || areasError;
  // A saved province may have left the list since. Before the areas load, the list is empty.
  const provinceNeeded =
    !value.provinceCode ||
    (provinces.length > 0 && !provinces.some(({ code }) => code === value.provinceCode));
  return (
    <>
      <div className={fields.pair} onKeyDown={keepEnter}>
        <AreaSelect
          name="province_code"
          label={labels.province}
          placeholder={areasLoading ? labels.loadingAreas : labels.provincePlaceholder}
          noMatch={labels.noMatch}
          areas={provinces}
          value={value.provinceCode}
          disabled={locked}
          error={errors.provinceCode}
          onChange={(provinceCode) => onChange({ provinceCode, wardCode: "" })}
        />
        <AreaSelect
          name="ward_code"
          label={labels.ward}
          placeholder={provinceNeeded ? labels.provinceFirst : labels.wardPlaceholder}
          noMatch={labels.noMatch}
          areas={wards}
          value={value.wardCode}
          disabled={locked || provinceNeeded}
          error={errors.wardCode}
          onChange={(wardCode) => onChange({ wardCode })}
        />
      </div>
      {areasError && (
        <div className={classes.areasError}>
          <ErrorText>{labels.areasError}</ErrorText>
          <RetryActionIcon label={labels.retryAreas} onClick={onRetryAreas} />
        </div>
      )}
      <TextInput
        name="address"
        label={labels.address}
        placeholder={labels.addressPlaceholder}
        required
        withAsterisk={false}
        maxLength={500}
        autoComplete="street-address"
        value={value.address}
        disabled={disabled}
        error={errors.address}
        onChange={(event) => onChange({ address: event.currentTarget.value })}
      />
    </>
  );
}
