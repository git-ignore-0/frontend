"use client";
import {useId,useRef,type ReactNode,type RefObject} from "react";
import {RemoveScroll} from "react-remove-scroll";
import {Icon} from "@/components/UI";
import {useOverlayDialog} from "./useOverlayDialog";

function IconButton({label,onClick}:{label:string;onClick:()=>void}){
  return <button type="button" className="icon-btn" aria-label={label} onClick={onClick}><Icon name="close" size={19}/></button>;
}

type OverlayProps = {
  title:string;
  onClose:()=>void;
  children:ReactNode;
  returnRef?:RefObject<HTMLElement|null>;
  closeLabel:string;
  descriptionId?:string;
};

/** Desktop centered dialog, mobile bottom sheet; uses Store surface/color tokens and the scroll lock of Mantine's dialogs. */
export function ResponsiveDialog({title,onClose,children,returnRef,closeLabel,descriptionId}:OverlayProps){
  const panelRef=useRef<HTMLElement>(null),titleId=useId();
  useOverlayDialog({panelRef,returnRef,onClose});
  return <RemoveScroll forwardProps><div className="filter-sheet nfv-responsive-dialog" onMouseDown={event=>{if(event.target===event.currentTarget)onClose();}}>
    <section className="filter-sheet-inner" role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descriptionId} tabIndex={-1} ref={panelRef}>
      <div className="nfv-dialog-head"><h2 id={titleId}>{title}</h2><IconButton label={closeLabel} onClick={onClose}/></div>
      <div className="nfv-dialog-body">{children}</div>
    </section>
  </div></RemoveScroll>;
}
