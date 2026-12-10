import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import test from "node:test";

const accountUrl=new URL("../src/screens/account-csa/csa-account-review.ts",import.meta.url).href;


function run(script){
  const result=spawnSync(process.execPath,["--experimental-strip-types","--input-type=module","--eval",script],{encoding:"utf8"});
  assert.equal(result.status,0,result.stderr||result.stdout);
}

test("member Account review follows the Backend Shipping Address requirements",()=>run(`
  import assert from "node:assert/strict";
  const account=await import(${JSON.stringify(accountUrl)});
  assert.deepEqual(account.csaAccountReview(),{complete:false,addressLabel:""});
  const address={name:"Người nhận",phone:"+84912345678",city:"Hà Nội",ward:"Phường Láng",detail:"25 Đường Láng",provinceCode:"01",wardCode:"00001",isSupported:true};
  assert.deepEqual(account.csaAccountReview(address),{complete:true,addressLabel:"25 Đường Láng, Phường Láng, Hà Nội"});
  for (const invalid of [
    {...address,isSupported:false}, {...address,isSupported:undefined}, {...address,phone:"123"}, {...address,name:" "},
    {...address,provinceCode:""}, {...address,wardCode:""}, {...address,detail:""},
  ]) {
    assert.equal(account.csaAccountReview(invalid).complete,false);
  }
`));

