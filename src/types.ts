export type Locale = "vi" | "en";
export type Screen = "home" | "about" | "workshops" | "plants" | "animals" | "tracker" | "testimonials" | "store" | "product" | "checkout" | "account" | "csa" | "csa-round-selection" | "csa-request" | "order-detail" | "order-share" | "success";
export type AccountTab = "orders" | "address" | "profile" | "csa" | "coins" | "rewards" | "redeem" | "referrals";
/** What a tab of the account shows below its main view. */
export type AccountSubView = { kind: "history" } | { kind: "order"; orderId: string };
export type Resource = "address" | "csa" | "coins" | "rewards" | "referrals";
export type FetchStatus = "loading" | "ready" | "error";
export interface Address { id?: string; name: string; phone: string; city: string; ward: string; detail: string; provinceCode?: string; wardCode?: string; isSupported?: boolean; shippingFeeVnd?: string|null; updatedAt?:string; shippingAddressVersion?:string; address?: string; isDefault?: boolean }
export interface Profile { name: string; phone: string; email: string | null; dateOfBirth: string | null }
export interface Recipient extends Address { note: string }
export interface OrderLine { id?: string; name: string; qty: number; price: number; unit: string }
export interface Order { id: string; date: string; status: string; count: number; lines: OrderLine[]; subtotal: number; saved: number; credits: number; total: number; name: string; phone: string; address: string; shipping: string }
export interface PageMeta { total?: number | null; nextCursor?: string | null }
export interface Paged<T> { items: T[]; total?: number | null; nextCursor?: string | null }
export interface RewardEntry { id: string; date: string; description?: string; giftName?: string; points: number; status?: string }
export interface Gift { id: string; name: string; image?: string; points: number }
export interface Rewards { balance?: number | null; gifts?: Gift[]; history?: RewardEntry[]; redemptions?: RewardEntry[]; pagination?: { points?: PageMeta; redemptions?: PageMeta; gifts?: PageMeta } }
/** One change of the coins (xu): positive when added, negative when spent. */
export interface CoinEntry { id: string; date: string; kind: string; amount: number; /** `null` once the order is deleted: it has no page to open. */ orderId: string | null; orderCode: string; byShop: boolean }
export interface Coins { balance: number; history: CoinEntry[]; pagination: { history: PageMeta } }
export interface ReferralPerson { id?: string; name?: string }
export interface Invitee { id: string; name: string; date: string }
export interface Referrals { code?: string; canEnterReferrer?: boolean; referrer?: ReferralPerson | null; invitedCount?: number; invitees?: Invitee[]; pagination?: {invitees?: PageMeta} }
export interface CSAQuota {productName?: string; productNameEn?: string; name?: string; total: number; remaining: number; reserved?: number; used?: number; unit?: string; unitEn?: string}
export interface CSAPayment {id: string; date?: string; dueDate?: string; amount: number; status: string; method?: string; methodEn?: string}
export interface CSAUsage {id?: string; date: string; orderId?: string; productName: string; productNameEn?: string; quantity: number; unit?: string; unitEn?: string; status?: string}
export interface CSA {id?:string;planName: string; planNameEn?: string; description?:string;status: string; startDate?: string; endDate?: string;extensionEndDate?:string;durationMonths?:number;monthlyPriceVnd?:string;totalPriceVnd?:string; contract?: {number?: string; signedAt?: string;status?:string; downloadUrl?: string}; quotas?: CSAQuota[]; paymentSchedule?: CSAPayment[]; payments?: CSAPayment[]; usage?: CSAUsage[]; history?: CSAUsage[];pagination?:{usage?:PageMeta}}
export interface CSAUpcoming {kind:"membership"|"purchase_request";id:string;requestCode?:string;planName:string;status:"scheduled"|"pending"|"payment_confirmed";durationMonths:number;amount:string;currency:string;startDate?:string;endDate?:string;createdAt?:string;expiresAt?:string}
export interface CSAOverview {active:CSA|null;frozen?:CSA|null;upcoming:CSAUpcoming[]}
export interface Session {authenticated?: boolean; subject?: string; binding?: string; hasCSA?: boolean; profile?: Partial<Profile>}
export interface CatalogData {storeProducts:Record<string,import("./store/store-product-snapshots").StoreProductSnapshot>; provinces: string[]; wards: Record<string, string[]>; addresses: Address[]; shippingAddress: Address | null; profile: Profile; authenticated: boolean; hasCSA: boolean; csa: CSAOverview | null; coins: Coins | null; rewards: Rewards | null; referrals: Referrals | null}
export interface Backend {
 getProvinces?(): Promise<unknown>; getWards?(province: string): Promise<unknown>;
 getAddress?(): Promise<Address | null>; getShippingAddress?(): Promise<Address | null>;
 getCSA?(): Promise<CSAOverview>; getCsaUsagePage?(arg:{cursor:string;limit:number}):Promise<Paged<CSAUsage>>; getRewards?(): Promise<Rewards | null>; getReferrals?(): Promise<Referrals | null>;
 getCoins?(): Promise<Coins>; getCoinsPage?(arg:{cursor:string}):Promise<Paged<CoinEntry>>;
 getRewardGiftsPage?(arg:{cursor:string}):Promise<Paged<Gift>>;
 getRewardHistoryPage?(arg:{type:"points"|"redemptions";cursor?:string}):Promise<Paged<RewardEntry>>;
 getReferralsPage?(arg:{cursor:string}):Promise<Paged<Invitee>>;
 saveAddress?(arg:Address):Promise<Address | void>; saveShippingAddress?(arg:Address):Promise<Address>;
 applyReferralCode?(arg:{code:string}):Promise<{referrer:ReferralPerson;canEnterReferrer:boolean}>;
 redeemGift?(arg:{giftId:string;idempotencyKey:string}):Promise<{balance:number;redemption:RewardEntry}>;
 validateCoupon?(arg:unknown):Promise<{valid:boolean;amount:number;message?:string}>; applyCoupon?(arg:unknown):Promise<unknown>; quoteOrder?(arg:unknown):Promise<unknown>;
 placeOrder?(arg:unknown):Promise<Order>;
}
declare global {interface Window { NFV_BACKEND?: Backend }}
