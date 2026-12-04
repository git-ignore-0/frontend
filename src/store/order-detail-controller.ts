import {AccountApiError} from "@/account/account-api";
import {isOrderAccessLost,type OrderAccessAdapter,type OrderMutation} from "./store-order-access";
import {isStoreContractUpgrade} from "./store-contract";
import {orderClock,orderDeadline,orderReselectionDeadline,type OrderDeadline} from "./store-order-deadline";
import type {StoreOrder} from "./store-order-model";
import {storeOrderActions} from "./store-order-presentation";

type Scope = Pick<OrderAccessAdapter,"identity"|"revision">;
type Connection = Pick<OrderAccessAdapter,"identity"|"revision"|"verification"|"orderId"|"mode"|"read"|"mutate"|"capabilities"|"isCurrent">;
type TimingAnchors = {deadline:OrderDeadline|null;reselection:OrderDeadline|null};
type Snapshot = TimingAnchors & {order:StoreOrder;supplied:boolean};
type ReadTrigger = "initial"|"manual"|"background"|"deadline"|"conflict";
type Resource =
 | {status:"loading"|"upgrade"|"retired";snapshot:null}
 | {status:"ready";snapshot:Snapshot;interruptedTrigger?:ReadTrigger}
 | {status:"refreshing";snapshot:Snapshot;blocking:boolean;trigger:ReadTrigger}
 | {status:"error";snapshot:Snapshot|null;interruptedTrigger?:ReadTrigger};
type Intent = {action:OrderMutation;key:string};
type Mutation =
 | {status:"idle";failed:boolean}
 | {status:"pending";intent:Intent;replaying:boolean}
 | {status:"uncertain";intent:Intent};
type ReadOperation = {abort:AbortController};
type Timing = {expired:boolean;canReselect:boolean};
const idle:Mutation={status:"idle",failed:false};
const loading:Resource={status:"loading",snapshot:null};
const noTiming:Timing={expired:false,canReselect:false};
export const ORDER_DETAIL_REFRESH_INTERVAL=30_000;
const sameScope=(left:Scope,right:Scope)=>left.identity===right.identity&&left.revision===right.revision;
const clampDeadline=(next:OrderDeadline|null,previous?:OrderDeadline|null)=>next&&previous?.key===next.key
 ?{key:next.key,at:Math.min(next.at,previous.at)}:next;
export function canSubmitOrder(resource:Resource|null){
 return resource?.status==="ready"||resource?.status==="refreshing"&&!resource.blocking;
}

export function orderDetailActions(order:StoreOrder,capabilities:OrderAccessAdapter["capabilities"]){
 const business=storeOrderActions(order);
 const cancelRefund=capabilities.cancelRefund&&business.cancelRefund;
 return {
  showPayment:capabilities.viewPayment&&business.showPayment,
  paymentQr:capabilities.viewPayment?business.paymentQr:null,
  report:capabilities.report&&business.report,
  cancel:capabilities.cancel&&business.cancel,
  cancelRefund,
  offerCancelRefund:cancelRefund&&(order.workflowVersion===2||order.status!=="payment_pending"),
  requestRefund:capabilities.requestRefund&&business.requestRefund,
  requestRefundNotice:business.requestRefund,
  buyAgain:capabilities.buyAgain&&business.buyAgain,
 };
}

type DetailState = {
 scope:Scope;
 resource:Resource;
 mutation:Mutation;
 timing:Timing;
};

/** One local resource. Operation tokens are independent from the observable state. */
export class OrderDetailController {
 private state:DetailState;
 private connection:Connection|null=null;
 private readOperation:ReadOperation|null=null;
 private mutationOperation:object|null=null;
 private boundary:{at:number;timer:number}|null=null;
 private anchors:TimingAnchors|null=null;
 private reconciledDeadline:string|null=null;
 private nextAutomaticRead=0;
 private nextShareBackgroundRead=0;
 private shareOrderId:string|null=null;
 private readonly listeners=new Set<()=>void>();

 constructor(access:Connection,initialOrder?:StoreOrder){
  const seeded=access.verification==="ready"&&access.orderId!==null&&initialOrder?.id.toLowerCase()===access.orderId.toLowerCase()
   ?this.snapshot(initialOrder,true):null;
  this.state={
   scope:{identity:access.identity,revision:access.revision},
   resource:seeded?{status:"ready",snapshot:seeded}:loading,
   mutation:idle,
   timing:this.timing(seeded),
  };
 }

 getSnapshot=()=>this.state;
 subscribe=(listener:()=>void)=>{
  this.listeners.add(listener);
  return ()=>{this.listeners.delete(listener)};
 };

 connect(access:Connection){
  const connection={...access};
  this.connection=connection;
  const {scope,resource:previous,mutation}=this.state;
  const sameIdentity=scope.identity===connection.identity;
  if(!sameIdentity){
   this.anchors=null;
   this.reconciledDeadline=null;
   this.nextAutomaticRead=0;
   this.nextShareBackgroundRead=0;
   this.shareOrderId=null;
  }
  const reuse=sameScope(scope,connection)&&connection.verification==="ready";
  const terminal=previous.status==="retired"||previous.status==="upgrade";
  const resource=reuse||sameIdentity&&terminal?previous:loading;
  this.update(resource,sameIdentity?mutation:idle,{identity:connection.identity,revision:connection.revision});

  // A Strict Mode setup that is cleaned up before dispatch does not start a GET.
  queueMicrotask(()=>{
   if(this.connection!==connection||connection.verification!=="ready")return;
   const resource=this.state.resource;
   if(resource.status==="loading")void this.load(connection,"initial");
   else if((resource.status==="ready"||resource.status==="error")&&resource.interruptedTrigger){
    void this.load(connection,resource.interruptedTrigger,true);
   }
   else this.checkDeadline();
  });
  return ()=>{
   if(this.connection!==connection)return;
   this.connection=null;
   if(connection.isCurrent?.()===false){
    this.retire();
    return;
   }
   this.abortRead();
   this.mutationOperation=null;
   this.clearBoundary();
   const {resource,mutation}=this.state;
   // A detached refresh keeps its trigger with the snapshot until a read or mutation replaces it.
   const restored:Resource=resource.status==="refreshing"
    ?{status:resource.blocking?"error":"ready",snapshot:resource.snapshot,interruptedTrigger:resource.trigger}
    :resource;
   if(restored!==resource||mutation.status==="pending"){
    this.update(restored,mutation.status==="pending"?{status:"uncertain",intent:mutation.intent}:mutation);
   }
  };
 }

 retry=(scope:Scope)=>this.load(scope,"manual");
 refresh=(scope:Scope)=>this.load(scope,"background");
 canView=(scope:Scope)=>scope===this.state.scope&&!!this.current(scope)&&!!this.state.resource.snapshot;

 private snapshot(order:StoreOrder,supplied:boolean):Snapshot{
  const receivedAt=orderClock();
  // Keep only deadline identities and monotonic anchors while verification hides the order.
  const anchors={
   deadline:clampDeadline(orderDeadline(order,receivedAt),this.anchors?.deadline),
   reselection:clampDeadline(orderReselectionDeadline(order,receivedAt),this.anchors?.reselection),
  };
  this.anchors=anchors;
  return {order,supplied,...anchors};
 }

 private timing(snapshot:Snapshot|null):Timing{
  if(!snapshot)return noTiming;
  const now=orderClock();
  return {
   expired:!!snapshot.deadline&&snapshot.deadline.at<=now,
   canReselect:!!snapshot.reselection&&snapshot.reselection.at>now,
  };
 }

 private update(resource:Resource,mutation=this.state.mutation,scope=this.state.scope){
  const timing=this.timing(resource.snapshot);
  this.state={scope,resource,mutation,timing};
  this.listeners.forEach(listener=>listener());
  this.scheduleBoundary();
 }

 private clearBoundary(){
  if(this.boundary)window.clearTimeout(this.boundary.timer);
  this.boundary=null;
 }

 private scheduleBoundary(){
  const snapshot=this.state.resource.snapshot;
  const next=snapshot?.deadline&&!this.state.timing.expired
   ?snapshot.deadline.at:this.state.timing.canReselect?snapshot?.reselection?.at:null;
  if(next===null||next===undefined||this.connection?.verification!=="ready"){
   this.clearBoundary();
  }else if(this.boundary?.at!==next){
   this.clearBoundary();
   const timer=window.setTimeout(()=>{
    this.boundary=null;
    this.checkDeadline();
   },Math.min(2_147_483_647,Math.max(0,Math.ceil(next-orderClock()))));
   this.boundary={at:next,timer};
  }
 }

 private checkDeadline(){
  const {resource,timing}=this.state,connection=this.connection;
  if(!connection||connection.verification!=="ready"||!resource.snapshot)return;
  const next=this.timing(resource.snapshot);
  if(timing.expired!==next.expired||timing.canReselect!==next.canReselect)this.update(resource);
  else this.scheduleBoundary();
  const deadline=resource.snapshot.deadline;
  if(next.expired&&deadline&&this.reconciledDeadline!==deadline.key){
   void this.load(connection,"deadline");
  }
 }

 private current(scope:Scope){
  const connection=this.connection;
  return connection?.verification==="ready"&&sameScope(connection,scope)&&connection.isCurrent?.()!==false&&
   this.state.resource.status!=="retired"&&this.state.resource.status!=="upgrade"
   ?connection:null;
 }

 private abortRead(){
  const operation=this.readOperation;
  this.readOperation=null;
  operation?.abort.abort();
 }

 private retire(){
  this.abortRead();
  this.mutationOperation=null;
  this.anchors=null;
  this.shareOrderId=null;
  this.update({status:"retired",snapshot:null},idle);
 }

 private requireUpgrade(intent=this.state.mutation.status==="uncertain"?this.state.mutation.intent:null){
  this.anchors=null;
  this.update({status:"upgrade",snapshot:null},intent?{status:"uncertain",intent}:idle);
 }

 private accept(order:StoreOrder,connection:Connection){
  const id=order.id.toLowerCase();
  if(connection.mode==="share"){
   if(this.shareOrderId!==null&&this.shareOrderId!==id)throw new AccountApiError("share_order_changed",502);
   this.shareOrderId=id;
  }else if(id!==connection.orderId?.toLowerCase()){
   throw connection.mode==="lookup"
    ?new AccountApiError("lookup_session_changed",404)
    :new AccountApiError("invalid_response",502);
  }
  return {status:"ready" as const,snapshot:this.snapshot(order,this.state.resource.snapshot?.supplied??false)};
 }

 private async load(scope:Scope,trigger:ReadTrigger,replacing=false){
  const connection=this.current(scope);
  if(!connection||this.readOperation||this.mutationOperation)return;
  const share=connection.mode==="share",now=orderClock();
  const deadline=this.anchors?.deadline;
  const deadlineAtDispatch=deadline&&deadline.at<=now?deadline.key:null;
  if(share&&trigger==="background"&&deadlineAtDispatch&&this.reconciledDeadline!==deadlineAtDispatch)trigger="deadline";
  const automatic=trigger==="background"||trigger==="deadline"||share&&trigger==="conflict";
  if(automatic&&now<this.nextAutomaticRead)return;
  if(share&&trigger==="background"&&!replacing&&now<this.nextShareBackgroundRead)return;
  if(share)this.nextShareBackgroundRead=now+ORDER_DETAIL_REFRESH_INTERVAL;

  const operation={abort:new AbortController()};
  this.readOperation=operation;
  const isCurrent=()=>this.connection===connection&&this.readOperation===operation&&connection.isCurrent?.()!==false;
  const previous=this.state.resource,snapshot=previous.snapshot;

  if(snapshot){
   const blocking=trigger!=="background"||previous.status==="error";
   this.update({status:"refreshing",snapshot,blocking,trigger});
  }else if(previous.status!=="loading"){
   this.update(loading);
  }

  try{
   const order=await connection.read(operation.abort.signal,isCurrent);
   if(isCurrent()){
    if(!share)this.nextAutomaticRead=0;
    this.update(this.accept(order,connection),this.state.mutation.status==="idle"?idle:this.state.mutation);
   }
  }catch(reason){
   if(!isCurrent())return;
   if(isOrderAccessLost(reason,connection.mode))this.retire();
   else if(isStoreContractUpgrade(reason))this.requireUpgrade();
   else{
    if(reason instanceof AccountApiError&&reason.status===429)this.cooldown(reason,share);
    this.update({status:"error",snapshot});
   }
  }finally{
   if(isCurrent()){
    this.readOperation=null;
    if(deadlineAtDispatch)this.reconciledDeadline=deadlineAtDispatch;
    this.checkDeadline();
   }
  }
 }

 private cooldown(reason:AccountApiError,share:boolean){
  const next=orderClock()+(share?reason.retryAfterMs??ORDER_DETAIL_REFRESH_INTERVAL:ORDER_DETAIL_REFRESH_INTERVAL);
  this.nextAutomaticRead=share?Math.max(this.nextAutomaticRead,next):next;
 }

 async submit(scope:Scope,action:OrderMutation):Promise<boolean>{
  const connection=this.current(scope),{resource,mutation}=this.state;
  if(!connection?.mutate||!connection.capabilities[action]||!resource.snapshot||
   this.mutationOperation||!canSubmitOrder(resource))return false;
  const {order,deadline}=resource.snapshot;
  const retry=mutation.status==="uncertain"?mutation.intent:null;
  if(retry&&retry.action!==action)return false;
  if(!retry&&!orderDetailActions(order,connection.capabilities)[action])return false;
  if(!retry&&action!=="requestRefund"&&deadline&&deadline.at<=orderClock()){
   this.checkDeadline();
   return false;
  }

  this.abortRead();
  const operation={},intent=retry??{action,key:action==="report"?"":crypto.randomUUID()};
  this.mutationOperation=operation;
  const isCurrent=()=>this.connection===connection&&this.mutationOperation===operation&&connection.isCurrent?.()!==false;
  this.update({status:"ready",snapshot:resource.snapshot},{status:"pending",intent,replaying:!!retry});
  try{
   const value=await connection.mutate(action,intent.key,isCurrent);
   if(!isCurrent())return false;
   this.update(this.accept(value,connection),idle);
   return true;
  }catch(reason){
   if(!isCurrent())return false;
   if(isOrderAccessLost(reason,connection.mode)){
    this.retire();
    return false;
   }
   if(isStoreContractUpgrade(reason)){
    this.requireUpgrade(retry);
    return false;
   }
   const status=reason instanceof AccountApiError?reason.status:0;
   if(connection.mode==="share"&&reason instanceof AccountApiError&&status===429)this.cooldown(reason,true);
   const replayBlocked=!!retry&&reason instanceof AccountApiError&&(status===429||reason.source==="bff");
   if(!status||status===408||status>=500||replayBlocked){
    this.update(this.state.resource,{status:"uncertain",intent});
    return false;
   }
   this.update(this.state.resource,{status:"idle",failed:true});
   if(status!==409)return false;
   this.mutationOperation=null;
   if(connection.mode==="share"&&orderClock()<this.nextAutomaticRead){
    this.update({status:"error",snapshot:resource.snapshot});
    return false;
   }
   void this.load(scope,"conflict");
   return true;
  }finally{
   if(isCurrent()){
    this.mutationOperation=null;
    this.checkDeadline();
   }
  }
 }
}
