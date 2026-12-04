import {parseStoredCart} from "../state/cart-persistence";
import type {StoreCart} from "./cart-checkout";
import {reviewCartSaleConfiguration} from "./cart-checkout";
import type {BuyAgainLine} from "./store-order-service";
type SessionStorage=Pick<Storage,"getItem"|"setItem"|"removeItem">;
export type BuyAgainSession={owner:string;orderId:string;sessionId:string;products?:StoreCart};
const key="nfv_store_buy_again_v1";
export function readBuyAgain(storage:SessionStorage,owner:string):BuyAgainSession|null{
 const raw=storage.getItem(key);if(!raw)return null;
 const value:unknown=JSON.parse(raw);
 if(!value||typeof value!=="object"||!("owner" in value)||value.owner!==owner)return null;
 if(!("orderId" in value)||typeof value.orderId!=="string"||!("sessionId" in value)||typeof value.sessionId!=="string")throw Error("invalid_buy_again");
 return {owner,orderId:value.orderId,sessionId:value.sessionId,...("products" in value?{products:parseStoredCart(value.products)}:{})};
}
export function saveBuyAgain(storage:SessionStorage,session:BuyAgainSession){storage.setItem(key,JSON.stringify(session))}
export function updateBuyAgain(storage:SessionStorage,scope:BuyAgainSession,update:(current:BuyAgainSession)=>BuyAgainSession):BuyAgainSession|null{
 const current=readBuyAgain(storage,scope.owner);
 if(!current||current.orderId!==scope.orderId||current.sessionId!==scope.sessionId)return null;
 const next=update(current);saveBuyAgain(storage,next);return next;
}
export function reviewBuyAgainProducts(session:BuyAgainSession,rows:BuyAgainLine[]):BuyAgainSession{
 const products={...session.products};
 for(const row of rows){
  const product=row.product;
  if(!product)continue;
  const mode=product.sale_mode??"unit";
  const line=products[row.productId]??{saleMode:row.saleMode??mode,quantity:row.quantity};
  products[row.productId]=reviewCartSaleConfiguration(line,mode,product.sale_configuration_fingerprint);
 }
 return {...session,products};
}
export function clearBuyAgain(storage:SessionStorage,owner:string,sessionId:string){if(readBuyAgain(storage,owner)?.sessionId===sessionId)storage.removeItem(key)}
/** Keep anonymous recovery dormant; discard it when a different owner is verified. */
export function retainBuyAgainOwner(storage:SessionStorage,owner:string|null){
 if(!owner)return;
 const raw=storage.getItem(key);if(!raw)return;
 try{const value:unknown=JSON.parse(raw);if(!value||typeof value!=="object"||!("owner" in value)||value.owner!==owner)storage.removeItem(key)}catch{storage.removeItem(key)}
}
