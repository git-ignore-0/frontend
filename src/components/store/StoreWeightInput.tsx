import {FormInput} from "@/components/UI";
import {STORE_COPY} from "@/data/store-copy";
import type {StoreLocale} from "@/store/store-model";

type Props = {
  id: string;
  locale: StoreLocale;
  value: string;
  onChange: (value:string)=>void;
  disabled?: boolean;
  describedBy?: string;
  invalid?: boolean;
};

export function StoreWeightInput({id,locale,value,onChange,disabled,describedBy,invalid}:Props) {
  return <div className="store-weight-control">
    <FormInput id={id} type="text" inputMode="decimal" value={value} disabled={disabled}
      onPaste={event=>{
        const pasted=event.clipboardData.getData("text/plain");
        if(!/[\r\n]/u.test(pasted))return;
        // A text input strips line breaks. Keep a separator so pasted rows cannot become one number.
        const {selectionStart,selectionEnd}=event.currentTarget;
        event.preventDefault();
        onChange(value.slice(0,selectionStart??value.length)+pasted.replace(/[\r\n]+/gu," ")+value.slice(selectionEnd??value.length));
      }}
      onChange={event=>onChange(event.currentTarget.value)} aria-label={`${STORE_COPY[locale].weight} (kg)`} aria-invalid={!!invalid}
      aria-describedby={describedBy}/>
    <span className="sm muted" aria-hidden="true">kg</span>
  </div>;
}
