import {FormTextarea} from "@/components/UI";
import {STORE_MAX_ORDER_NOTE_LENGTH,normalizeOrderNote,orderNoteLength,orderNoteTooLong} from "@/store/store-limits";
import type {Locale} from "@/types";

const COPY={
 vi:{label:"Ghi chú đơn hàng",tooLong:`Ghi chú không được vượt quá ${STORE_MAX_ORDER_NOTE_LENGTH} ký tự.`},
 en:{label:"Order note",tooLong:`Order note must be ${STORE_MAX_ORDER_NOTE_LENGTH} characters or fewer.`},
} as const;

/** One note for the whole order, sent with the checkout and never edited afterwards. */
export function StoreOrderNoteField({locale,value,onChange,disabled}:{locale:Locale;value:string;onChange:(value:string)=>void;disabled:boolean}){
 const copy=COPY[locale],invalid=orderNoteTooLong(value);
 return <div className="store-order-note">
  <label className="label" htmlFor="storeOrderNote">{copy.label}</label>
  <FormTextarea id="storeOrderNote" rows={3} aria-invalid={invalid} aria-describedby={invalid?"storeOrderNoteError":undefined} value={value} disabled={disabled} onChange={event=>onChange(event.target.value)}/>
  <div className="store-order-note-foot xs muted">{orderNoteLength(normalizeOrderNote(value))}/{STORE_MAX_ORDER_NOTE_LENGTH}</div>
  {invalid&&<p id="storeOrderNoteError" className="help-error" role="alert">{copy.tooLong}</p>}
 </div>;
}
