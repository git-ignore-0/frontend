import assert from "node:assert/strict";
import test from "node:test";
import {loadStoreModule,unitCartLine} from "./helpers/load-store-module.mjs";

function loadCartPersistence(){
  return loadStoreModule(new URL("../src/state/cart-persistence.ts",import.meta.url));
}

const plain=value=>JSON.parse(JSON.stringify(value));

function memoryStorage(initial={}){
  const values=new Map(Object.entries(initial));
  return {
    getItem:key=>values.get(key)??null,
    setItem:(key,value)=>values.set(key,value),
    removeItem:key=>values.delete(key),
  };
}

test("cart survives a document reload within the browser session",async()=>{
  const {loadCart,saveCart}=await loadCartPersistence();
  const storage=memoryStorage();
  const cart={vegetable_1:unitCartLine(2),rice:unitCartLine(1)};
  saveCart(storage,cart,{});
  assert.deepEqual(plain(loadCart(storage)),{cart,cartWeightDrafts:{}});
});

test("invalid or unsafe persisted cart entries are discarded",async()=>{
  const {loadCart}=await loadCartPersistence();
  const storage=memoryStorage({
    "nfv-cart-v1":JSON.stringify({good:3,zero:0,negative:-1,huge:1500,fraction:1.5,"bad id":2}),
  });
  assert.deepEqual(plain(loadCart(storage).cart),{good:unitCartLine(3),huge:unitCartLine(999)});
});

test("empty carts prevent restoring legacy products",async()=>{
  const {CART_STORAGE_KEY,saveCart}=await loadCartPersistence();
  const storage=memoryStorage({[CART_STORAGE_KEY]:"stale"});
  saveCart(storage,{},{});
  assert.equal(storage.getItem(CART_STORAGE_KEY),"{}");
});

test("only pending edits for weight lines survive a cart save",()=>{
  const {loadCart,saveCart}=loadCartPersistence();
  const storage=memoryStorage();
  const weight={saleMode:"weight",quantity:535};
  const cart={fish:weight,meat:weight,rice:unitCartLine(1)};
  const pending={value:"0.535",locale:"vi"},applied={value:"0,535",locale:"vi"};
  saveCart(storage,cart,{fish:pending,meat:applied,rice:pending,missing:pending});
  assert.deepEqual(plain(loadCart(storage)),{cart,cartWeightDrafts:{fish:pending}});
  saveCart(storage,cart,{});
  assert.deepEqual(plain(loadCart(storage)),{cart,cartWeightDrafts:{}});
});

test("confirmed unavailability survives a document reload for items outside the cart",async()=>{
  const {loadBlockedStoreProducts,saveBlockedStoreProducts}=await loadCartPersistence();
  const storage=memoryStorage();
  saveBlockedStoreProducts(storage,{soldOut:0,unpublished:null,available:5,"bad id":null});
  assert.deepEqual(plain(loadBlockedStoreProducts(storage)),{soldOut:0,unpublished:null});
  saveBlockedStoreProducts(storage,{soldOut:3,unpublished:2});
  assert.deepEqual(plain(loadBlockedStoreProducts(storage)),{});
});
