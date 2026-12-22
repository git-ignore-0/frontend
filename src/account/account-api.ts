import {accountUpstreamTarget} from "./bff-path.ts";
import {capturePageSession,GUEST_SESSION_BINDING,isPageSessionCurrent,PUBLIC_SESSION_HEADER,retirePageSession} from "../auth/public-session-context.ts";
import {readRetryAfterMs} from "../lib/public-request.ts";

type JsonRecord = Record<string, unknown>;
const isRecord=(value:unknown):value is JsonRecord=>!!value&&typeof value==="object"&&!Array.isArray(value);
type PublicRequestPolicy = "share-bearer";
const shareErrorCodes = new Set([
  "invalid_request","invalid_origin","not_found","upstream_timeout","upstream_unavailable",
  "store_order_not_found","store_order_state_conflict",
  "version_conflict","commerce_contract_upgrade_required","permission_denied","insufficient_scope",
  "csrf_failed","csrf_rejected","csrf_token_invalid",
]);

export class AccountApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly context?: JsonRecord;
  readonly source: "backend"|"bff"|"client";
  readonly retryAfterMs?: number;

  constructor(code: string, status: number, context?: JsonRecord, source:"backend"|"bff"|"client"="client", retryAfterMs?: number) {
    super(code);
    this.name = "AccountApiError";
    this.code = code;
    this.status = status;
    this.context = context;
    this.source = source;
    this.retryAfterMs = retryAfterMs;
  }
}

export function isPublicAccessDenied(error: unknown): boolean {
  return error instanceof AccountApiError && error.status===403 &&
    !["invalid_origin","csrf_failed","csrf_rejected","csrf_token_invalid"].includes(error.code);
}

export async function publicResponse<T>(url: string, init: RequestInit | undefined, bound: boolean, read: (response:Response)=>Promise<T>, isCurrent:()=>boolean=()=>true, policy?:PublicRequestPolicy): Promise<T> {
  const shareBearer=policy==="share-bearer";
  const browserBound=bound&&!shareBearer&&typeof document!=="undefined";
  const expected=browserBound?capturePageSession():null;
  const requireCurrent=(status:number)=>{
    if(!browserBound)return;
    if(!expected)throw new AccountApiError("session_unverified",409);
    if(isPageSessionCurrent(expected))return;
    retirePageSession(expected);
    // A request already sent might have committed before the session changed.
    throw new AccountApiError("session_changed",status);
  };
  requireCurrent(409);
  const headers=new Headers(init?.headers);
  if(init?.body){
    // A FormData body brings its own multipart type.
    if(typeof init.body==="string")headers.set("Content-Type","application/json");
    headers.set("X-NFV-Public-Request","1");
  }
  if(expected)headers.set(PUBLIC_SESSION_HEADER,expected.binding);
  else headers.delete(PUBLIC_SESSION_HEADER);
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      credentials: shareBearer?"omit":"same-origin",
      ...(shareBearer?{mode:"same-origin",redirect:"error",referrer:"",referrerPolicy:"same-origin"}:{}),
      cache: "no-store",
      headers,
    });
  } catch (error) {
    requireCurrent(0);
    if(init?.signal?.aborted)throw init.signal.reason;
    throw new AccountApiError(error instanceof DOMException&&error.name==="TimeoutError"?"request_timeout":"network_error", 0);
  }
  if(!response.ok){
    const payload:unknown=await response.json().catch(()=>null);
    const body=isRecord(payload)?payload:{};
    const errors = Array.isArray(body.errors) ? body.errors : [];
    const first=isRecord(errors[0])?errors[0]:{};
    const responseCode = typeof first.code === "string"
      ? first.code
      : typeof body.error === "string"
        ? body.error
        : "request_failed";
    const code = shareBearer&&!shareErrorCodes.has(responseCode)?"request_failed":responseCode;
    // Binding changes invalidate the page independently of the requesting operation.
    if(browserBound&&(code==="session_changed"||response.status===401&&expected?.binding!==GUEST_SESSION_BINDING&&isCurrent()))retirePageSession(expected);
    else requireCurrent(0);
    if(init?.signal?.aborted)throw init.signal.reason;
    const context=!shareBearer&&isRecord(first.context)?first.context:undefined;
    const source=typeof first.code==="string"&&!Object.hasOwn(body,"error")?"backend":"bff";
    const retryAfterMs=shareBearer?readRetryAfterMs(response.headers.get("Retry-After")):undefined;
    throw new AccountApiError(code, response.status, context, source, retryAfterMs);
  }
  requireCurrent(0);
  try {
    const result=await read(response);
    requireCurrent(0);
    init?.signal?.throwIfAborted();
    return result;
  } catch(error) {
    requireCurrent(0);
    init?.signal?.throwIfAborted();
    throw error;
  }
}

export function publicJson(url:string,init:RequestInit|undefined,bound:boolean,isCurrent?:()=>boolean,policy?:PublicRequestPolicy):Promise<JsonRecord>{
  return publicResponse(url,init,bound,async response=>{
    const payload:unknown=await response.json().catch(()=>null);
    if(!isRecord(payload))throw new AccountApiError("invalid_response",502);
    return payload;
  },isCurrent,policy);
}

export function accountApi(path: string, init?: RequestInit): Promise<JsonRecord> {
  const method=init?.method==="POST"||init?.method==="PUT"?init.method:"GET";
  const target=accountUpstreamTarget(path.split("?",1)[0].split("/"),method);
  return publicJson(`/api/account/${path}`,init,!!target&&target.session!=="none");
}
