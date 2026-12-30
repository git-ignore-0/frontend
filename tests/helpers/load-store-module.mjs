import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import vm from "node:vm";

const ts=createRequire(import.meta.url)("typescript");
const src=new URL("../../src/",import.meta.url);
const modules=new Map();

export function loadStoreModule(url){
 const file=new URL(url.href.endsWith(".ts")?url.href:`${url.href}.ts`);
 if(modules.has(file.href))return modules.get(file.href);
 const exports={};modules.set(file.href,exports);
 const {outputText}=ts.transpileModule(readFileSync(file,"utf8"),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
 });
 vm.runInNewContext(outputText,{exports,URL,URLSearchParams,Intl,require(name){
  if(name==="@/config/site-brand")return {SITE_ORIGIN:"https://naturalfarmingvietnam.com"};
  return loadStoreModule(name.startsWith("@/")?new URL(name.slice(2),src):new URL(name,file));
 }});
 return exports;
}

export function loadStoreDependency(name){
 if(name==="../state/cart-persistence")return loadStoreModule(new URL("state/cart-persistence.ts",src));
 const match=/^(?:@\/store\/|\.\.?\/(?:store\/)?)(store-contract|store-quantity|store-limits|store-format|store-request|cart-checkout|store-product-detail|store-product-offer)(?:\.ts)?$/.exec(name);
 if(match)return loadStoreModule(new URL(`store/${match[1]}.ts`,src));
 if(name==="./store-order-model")return loadStoreModule(new URL("store/store-order-model.ts",src));
 if(name==="@/lib/payment-presentation"||name==="../lib/payment-presentation")return loadStoreModule(new URL("lib/payment-presentation.ts",src));
 if(name==="@/lib/price-range")return loadStoreModule(new URL("lib/price-range.ts",src));
 if(name==="@/lib/weight-draft")return loadStoreModule(new URL("lib/weight-draft.ts",src));
 if(name==="../lib/format")return loadStoreModule(new URL("lib/format.ts",src));
 if(name==="../lib/date-format")return loadStoreModule(new URL("lib/date-format.ts",src));
 return undefined;
}

export function unitCartLine(quantity){
 return {saleMode:"unit",quantity};
}

export function unitProductV2(product){
 return {sale_mode:"unit",min_order_quantity:1,price_basis_quantity:1,
  max_order_quantity:Math.min(999,product.available_quantity),sale_configuration_fingerprint:"a".repeat(64),...product};
}
