import type {CsaPurchaseRequest} from "@/account/csa-service";

export type CsaRequestStatusView={labelKey:string;tone:"completed"|"processing"};

/** One label and tone per request outcome, shared by the account lists and the detail page. */
export function csaRequestStatusView({status,expiredReason}:{status:CsaPurchaseRequest["status"]|"scheduled";expiredReason?:CsaPurchaseRequest["expiredReason"]}):CsaRequestStatusView{
  if(status==="approved"||status==="scheduled")return {labelKey:"csa.requestApproved",tone:"completed"};
  if(status==="rejected")return {labelKey:"csa.requestRejected",tone:"processing"};
  if(status==="expired")return {labelKey:expiredReason==="customer_cancelled"?"csa.request.cancelledStatus":"csa.requestExpired",tone:"processing"};
  return {labelKey:status==="payment_confirmed"?"csa.pendingTitle":"csa.requestPending",tone:"processing"};
}
