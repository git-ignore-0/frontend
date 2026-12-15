import type {ReactNode} from "react";
import {Icon} from "@/components/UI";
import {formatDateTime} from "@/lib/date-format";
import type {StoreOrderStatusView,StoreOrderTimelineEntry} from "@/store/store-order-presentation";

type Labels={stages:string;timeline:string;show:string;hide:string};

/** One status card for every way of viewing an order: what stage it is in, how far it got, and when. */
export function StoreOrderStatusCard({view,timeline,labels,children}:{view:StoreOrderStatusView;timeline:StoreOrderTimelineEntry[];labels:Labels;children?:ReactNode}){
 return <div className="store-order-status-card" data-tone={view.tone}>
  <div className="store-order-status-head">
   <span className="store-order-status-icon"><Icon name={view.icon} size={18}/></span>
   <div>
    <p className="store-order-status-title">{view.headline}</p>
    {view.description&&<p className="store-order-status-text">{view.description}</p>}
    {view.time&&<p className="store-order-status-text">{view.timeLabel} <time dateTime={view.time}>{formatDateTime(view.time)}</time></p>}
   </div>
  </div>
  {view.reason&&<p className="store-order-status-reason">{view.reason}</p>}
  <ol className="store-order-stages" aria-label={labels.stages}>{view.stages.map(stage=>
   <li key={stage.key} data-state={stage.state} aria-current={stage.state==="current"?"step":undefined}>{stage.label}</li>)}</ol>
  {children}
  <details className="store-order-timeline-toggle" open={view.tone==="cancelled"||undefined}>
   <summary><span className="store-history-expand">{labels.show}</span><span className="store-history-collapse">{labels.hide}</span><Icon name="chev" size={14}/></summary>
   <ul className="store-order-timeline" aria-label={labels.timeline}>{timeline.map(entry=>
    <li key={entry.key} data-cancelled={entry.cancelled||undefined}><span>{entry.label}</span><time dateTime={entry.time}>{formatDateTime(entry.time)}</time></li>)}</ul>
  </details>
 </div>;
}
