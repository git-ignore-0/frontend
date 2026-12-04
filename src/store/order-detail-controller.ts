import {AccountApiError} from "@/account/account-api";
import {isOrderAccessLost,type OrderAccessAdapter,type OrderMutation} from "./store-order-access";
import {isStoreContractUpgrade} from "./store-contract";
import {orderClock,orderDeadline,orderReselectionDeadline} from "./store-order-deadline";
import type {StoreOrder} from "./store-order-model";
import {storeOrderActions} from "./store-order-presentation";

type Scope = Pick<OrderAccessAdapter,"identity"|"revision">;
type Connection = Pick<OrderAccessAdapter,"identity"|"revision"|"verification"|"orderId"|"mode"|"read"|"mutate"|"capabilities">;
type Snapshot = {
 order:StoreOrder;
 deadline:ReturnType<typeof orderDeadline>;
 reselectionAt:number|null;
 supplied:boolean;
};
type Resource =
 | {status:"loading"|"upgrade"|"retired";snapshot:null}
 | {status:"ready";snapshot:Snapshot}
 | {status:"refreshing";snapshot:Snapshot;blocking:boolean}
 | {status:"error";snapshot:Snapshot|null};
type Intent = {action:OrderMutation;key:string};
type Mutation =
 | {status:"idle";failed:boolean}
 | {status:"pending";intent:Intent;replaying:boolean}
 | {status:"uncertain";intent:Intent};
type ReadTrigger = "initial"|"manual"|"background"|"deadline"|"conflict";
type ReadOperation = {abort:AbortController};
type Timing = {expired:boolean;canReselect:boolean};
const idle:Mutation={status:"idle",failed:false};
const loading:Resource={status:"loading",snapshot:null};
const noTiming:Timing={expired:false,canReselect:false};
const sameScope=(left:Scope,right:Scope)=>left.identity===right.identity&&left.revision===right.revision;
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
 private reconciledDeadline:string|null=null;
 private nextAutomaticRead=0;
 private readonly listeners=new Set<()=>void>();

 constructor(access:Connection,initialOrder?:StoreOrder){
  const seeded=access.verification==="ready"&&initialOrder?.id.toLowerCase()===access.orderId.toLowerCase()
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

 connect(connection:Connection){
  this.connection=connection;
  const sameIdentity=this.state.scope.identity===connection.identity;
  if(!sameIdentity){
   this.reconciledDeadline=null;
   this.nextAutomaticRead=0;
  }
  const previous=this.state.mutation;
  const mutation=!sameIdentity?idle:previous.status==="pending"
   ?{status:"uncertain" as const,intent:previous.intent}:previous;
  const resource=sameIdentity&&this.state.resource.status==="retired"
   ?this.state.resource
   :sameScope(this.state.scope,connection)&&connection.verification==="ready"
    ?this.state.resource:loading;
  this.update(resource,mutation,{identity:connection.identity,revision:connection.revision});

  // A Strict Mode setup that is cleaned up before dispatch does not start a GET.
  queueMicrotask(()=>{
   if(this.connection!==connection||connection.verification!=="ready")return;
   if(this.state.resource.status==="loading")void this.load(connection,"initial");
   else this.checkDeadline();
  });
  return ()=>{
   if(this.connection!==connection)return;
   this.connection=null;
   this.abortRead();
   this.mutationOperation=null;
   this.clearBoundary();
  };
 }

 retry=(scope:Scope)=>this.load(scope,"manual");
 refresh=(scope:Scope)=>this.load(scope,"background");
 canView=(scope:Scope)=>scope===this.state.scope&&!!this.current(scope)&&!!this.state.resource.snapshot;

 private snapshot(order:StoreOrder,supplied:boolean,previous?:Snapshot|null):Snapshot{
  const receivedAt=orderClock(),deadline=orderDeadline(order,receivedAt);
  if(deadline&&previous?.deadline?.key===deadline.key)deadline.at=Math.min(deadline.at,previous.deadline.at);
  let reselectionAt=orderReselectionDeadline(order,receivedAt);
  if(reselectionAt!==null&&previous&&previous.reselectionAt!==null&&
   order.csa?.selection.reopenUntil===previous.order.csa?.selection.reopenUntil&&
   order.csa?.round.deliveryDate===previous.order.csa?.round.deliveryDate){
   reselectionAt=Math.min(reselectionAt,previous.reselectionAt);
  }
  return {order,supplied,deadline,reselectionAt};
 }

 private timing(snapshot:Snapshot|null):Timing{
  if(!snapshot)return noTiming;
  const now=orderClock();
  return {
   expired:!!snapshot.deadline&&snapshot.deadline.at<=now,
   canReselect:snapshot.reselectionAt!==null&&snapshot.reselectionAt>now,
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
   ?snapshot.deadline.at:this.state.timing.canReselect?snapshot?.reselectionAt:null;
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
  return connection?.verification==="ready"&&sameScope(connection,scope)&&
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
  this.update({status:"retired",snapshot:null},idle);
 }

 private accept(order:StoreOrder,connection:Connection){
  if(order.id.toLowerCase()!==connection.orderId.toLowerCase()){
   throw connection.mode==="lookup"
    ?new AccountApiError("lookup_session_changed",404)
    :new AccountApiError("invalid_response",502);
  }
  const previous=this.state.resource.snapshot;
  return {status:"ready" as const,snapshot:this.snapshot(order,previous?.supplied??false,previous)};
 }

 private async load(scope:Scope,trigger:ReadTrigger){
  const connection=this.current(scope);
  if(!connection||this.readOperation||this.mutationOperation)return;
  const automatic=trigger==="background"||trigger==="deadline";
  if(automatic&&orderClock()<this.nextAutomaticRead)return;

  const operation={abort:new AbortController()};
  this.readOperation=operation;
  const isCurrent=()=>this.connection===connection&&this.readOperation===operation;
  const previous=this.state.resource,snapshot=previous.snapshot;
  const deadlineAtDispatch=snapshot?.deadline&&snapshot.deadline.at<=orderClock()?snapshot.deadline.key:null;

  if(snapshot){
   const blocking=trigger!=="background"||previous.status==="error";
   this.update({status:"refreshing",snapshot,blocking});
  }else if(previous.status!=="loading"){
   this.update(loading);
  }

  try{
   const order=await connection.read(operation.abort.signal,isCurrent);
   if(isCurrent()){
    this.nextAutomaticRead=0;
    this.update(this.accept(order,connection),this.state.mutation.status==="idle"?idle:this.state.mutation);
   }
  }catch(reason){
   if(!isCurrent())return;
   if(isOrderAccessLost(reason))this.retire();
   else if(isStoreContractUpgrade(reason))this.update({status:"upgrade",snapshot:null},idle);
   else{
    if(reason instanceof AccountApiError&&reason.status===429)this.nextAutomaticRead=orderClock()+30_000;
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
  const isCurrent=()=>this.connection===connection&&this.mutationOperation===operation;
  this.update({status:"ready",snapshot:resource.snapshot},{status:"pending",intent,replaying:!!retry});
  try{
   const value=await connection.mutate(action,intent.key,isCurrent);
   if(!isCurrent())return false;
   this.update(this.accept(value,connection),idle);
   return true;
  }catch(reason){
   if(!isCurrent())return false;
   if(isOrderAccessLost(reason)){
    this.retire();
    return false;
   }
   if(isStoreContractUpgrade(reason)){
    // There is no safe response snapshot after a contract rejection.
    this.update({status:"upgrade",snapshot:null},retry?{status:"uncertain",intent}:idle);
    return false;
   }
   const status=reason instanceof AccountApiError?reason.status:0;
   const replayBlocked=!!retry&&reason instanceof AccountApiError&&(status===429||reason.source==="bff");
   if(!status||status===408||status>=500||replayBlocked){
    this.update(this.state.resource,{status:"uncertain",intent});
    return false;
   }
   this.update(this.state.resource,{status:"idle",failed:true});
   if(status!==409)return false;
   this.mutationOperation=null;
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
