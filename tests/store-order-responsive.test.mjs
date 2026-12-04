import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {test} from "node:test";

const require=createRequire(import.meta.url);
const postcss=require("postcss");
const stylesheet=postcss.parse(readFileSync(new URL("../app/styles/81-store-commerce.css",import.meta.url),"utf8"));

function declarations(selector,maxWidth){
 const properties={};
 stylesheet.walkRules(rule=>{
  const parent=rule.parent;
  const scope=maxWidth===undefined?parent===stylesheet:
   parent.name==="media"&&parent.params.replace(/\s+/g,"")===`(max-width:${maxWidth}px)`;
  if(scope&&rule.selectors.includes(selector))rule.walkDecls(({prop,value})=>{properties[prop]=value;});
 });
 return properties;
}

test("the order breadcrumb uses the same parent control at the compact navigation breakpoint",()=>{
 assert.equal(declarations(".store-page-parent-back").display,"none");
 assert.equal(declarations(".store-page-breadcrumb-current").display,"inline-flex");
 assert.equal(declarations(".store-page-breadcrumb-current",600).display,"inline");
 assert.equal(declarations(".order-detail-page .store-page-parent-back",600).display,"inline-flex");
 assert.equal(declarations(".order-detail-page .store-page-breadcrumb-current",600).display,"none");
 assert.equal(declarations(".order-detail-page .store-page-breadcrumb",600).overflow,"visible");
});

test("the local breadcrumb button uses the Store foreground token",()=>{
 assert.equal(declarations("button.store-page-parent").color,"var(--green)");
});

test("an order without a transfer panel has no reserved transfer track",()=>{
 const desktop=declarations(".store-order-flow");
 const compact=declarations(".store-order-flow",980);
 assert.equal(desktop["grid-template-columns"].replace(/\s/g,""),"minmax(0,1fr)315px");
 assert.equal(desktop["grid-template-areas"],'"status payment" "address payment" "products payment"');
 assert.equal(compact["grid-template-columns"].replace(/\s/g,""),"minmax(0,1fr)");
 assert.equal(compact["grid-template-areas"],'"status" "address" "products" "payment"');
});

test("the rendered transfer panel sits in the main column and above the summary on compact screens",()=>{
 const withTransfer=".store-order-flow:has(>.store-order-transfer)";
 const desktop=declarations(withTransfer);
 const compact=declarations(withTransfer,980);
 assert.equal(desktop["grid-template-areas"],'"status payment" "address payment" "products payment" "transfer payment"');
 assert.equal(compact["grid-template-areas"],'"status" "address" "products" "transfer" "payment"');
});
