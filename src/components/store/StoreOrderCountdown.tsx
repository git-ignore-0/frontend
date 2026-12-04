"use client";

import {useEffect,useState} from "react";
import {formatOrderCountdown,orderClock} from "@/store/store-order-deadline";

function displaySeconds(remaining:number):number|null {
  return remaining>0?Math.floor(remaining/1000):null;
}

export function StoreOrderCountdown({at,expiredLabel}:{at:number;expiredLabel:string}) {
  const [display,setDisplay]=useState(()=>({at,seconds:displaySeconds(at-orderClock())}));

  useEffect(()=>{
    let timer:number;
    const schedule=(remaining:number)=>{
      // The displayed seconds round down and the expired label starts at the deadline.
      const delay=remaining>0?Math.min(remaining,remaining%1000+1):0;
      timer=window.setTimeout(tick,Math.ceil(delay));
    };
    const tick=()=>{
      const remaining=at-orderClock(),seconds=displaySeconds(remaining);
      setDisplay(previous=>previous.at===at&&previous.seconds===seconds?previous:{at,seconds});
      if(remaining>0)schedule(remaining);
    };
    schedule(at-orderClock());
    return ()=>window.clearTimeout(timer);
  },[at]);

  const seconds=display.at===at?display.seconds:displaySeconds(at-orderClock());
  return seconds===null?expiredLabel:formatOrderCountdown(seconds*1000);
}
