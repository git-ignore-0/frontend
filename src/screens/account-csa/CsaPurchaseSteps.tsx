import {Icon} from "@/components/UI";
import {copyText} from "@/data/account-copy";
import type {Locale} from "@/types";

export type CsaPurchaseStep="choose"|"account"|"terms"|"payment";
const STEPS:CsaPurchaseStep[]=["choose","account","terms","payment"];

/** The four stages of buying a plan; `done` marks them all complete once the transfer is reported. */
export function CsaPurchaseSteps({locale,current}:{locale:Locale;current:CsaPurchaseStep|"done"}){
  const L=(key:string)=>copyText(locale,key),active=current==="done"?STEPS.length:STEPS.indexOf(current);
  return <nav className="csa-buy-steps" aria-label={L("csa.stepsLabel")}>{STEPS.map((step,index)=><span key={step} className={`csa-buy-step ${index===active?"is-current":index<active?"is-done":""}`} aria-current={index===active?"step":undefined}><span className="index">{index<active?<Icon name="check" size={11}/>:index+1}</span><span>{L(`csa.step.${step}`)}</span></span>)}</nav>;
}
