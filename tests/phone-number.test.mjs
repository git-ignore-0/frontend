import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import test from "node:test";

const moduleUrl=new URL("../src/lib/phone-number.ts",import.meta.url).href;

test("Vietnamese phone contracts distinguish user input, stored data and display",()=>{
  const result=spawnSync(process.execPath,["--experimental-strip-types","--input-type=module","--eval",`
    import assert from "node:assert/strict";
    const phone=await import(${JSON.stringify(moduleUrl)});
    assert.equal(phone.normalizeLocalVietnamPhone("0981234567"),"+84981234567");
    assert.equal(phone.normalizeLocalVietnamPhone("02412345678"),"+842412345678");
    assert.equal(phone.normalizeLocalVietnamPhone("0612345678"),"+84612345678");
    assert.equal(phone.isCanonicalVietnamPhone("+84612345678","identity"),false);
    assert.equal(phone.isCanonicalVietnamPhone("+842412345678","identity"),true);
    assert.equal(phone.isCanonicalVietnamPhone("02412345678","identity"),false);
    for(const value of ["","0","84","+84","84981234567","+84981234567","0981 234567","0981-234567",
      "0981234567 ","0981234567\\n","0981234567x","098123456789","０９８１２３４５６７"]){
      assert.equal(phone.normalizeLocalVietnamPhone(value),"",JSON.stringify(value));
    }
    assert.equal(phone.normalizeVietnamPhone("+84 981-234-567"),"+84981234567");
    assert.equal(phone.normalizeVietnamPhone("+84\\t981-234-567"),"+84981234567");
    assert.equal(phone.normalizeVietnamPhone("090 123 4567"),"+84901234567");
    assert.equal(phone.normalizeVietnamPhone("123"),"");
    assert.equal(phone.formatVietnamPhone("+84981234567"),"0981234567");
    assert.equal(phone.formatVietnamPhone(" 84 981.234-567 "),"0981234567");
    assert.equal(phone.formatVietnamPhone("(+84) 24 1234 5678"),"02412345678");
    assert.equal(phone.formatVietnamPhone("+84\\t981-234-567"),"+84\\t981-234-567");
    assert.equal(phone.formatVietnamPhone("0981234567\\n"),"0981234567\\n");
    assert.equal(phone.formatVietnamPhone("+12025550123"),"+12025550123");
    assert.equal(phone.formatVietnamPhone(" legacy contact ")," legacy contact ");
    assert.equal(phone.formatVietnamPhone(null),null);
    assert.equal(phone.formatVietnamPhone(undefined),null);
    assert.equal(phone.formatVietnamPhone(""),"");
    assert.equal(phone.formatVietnamPhone("   "),"   ");
    for(const value of ["0981234567","+84981234567","84981234567","(+84) 981-234-567"]){
      assert.equal(phone.normalizeTelephoneNumber(value),"+84981234567");
    }
    assert.equal(phone.normalizeTelephoneNumber("024 1234 5678"),"+842412345678");
    assert.equal(phone.normalizeTelephoneNumber("+1 (202) 555-0123"),"+12025550123");
    assert.equal(phone.normalizeTelephoneNumber("202-555-0123"),"2025550123");
    assert.equal(phone.normalizeTelephoneNumber(""),"");
    assert.equal(phone.normalizeTelephoneNumber("   "),"");
  `],{encoding:"utf8"});
  assert.equal(result.status,0,result.stderr||result.stdout);
});

test("editable mobile phones follow Admin without narrowing stored or historical contracts",()=>{
  const result=spawnSync(process.execPath,["--experimental-strip-types","--input-type=module","--eval",`
    import assert from "node:assert/strict";
    const phone=await import(${JSON.stringify(moduleUrl)}),ready=value=>({value,entry:"ready"});
    for(const prefix of ["03","05","07","08","09"]){
      const value=prefix+"12345678";
      assert.equal(phone.normalizeEditablePhone(ready(value)),"+84"+value.slice(1));
      assert.equal(phone.isEditablePhoneValid(ready(value),true),true);
    }
    for(const value of ["","09123","09123456789","912345678","0612345678","02412345678","0912345678\\n","84912345678","+84912345678","０９１２３４５６７８"]){
      assert.equal(phone.normalizeEditablePhone(ready(value)),null,JSON.stringify(value));
      assert.equal(phone.isEditablePhoneValid(ready(value),true),false);
    }
    assert.equal(phone.isEditablePhoneValid(ready("")),true);
    for(const entry of ["rejected","composing"]){
      for(const value of ["","0912345678"]){
        assert.equal(phone.isEditablePhoneValid({value,entry}),false);
        assert.equal(phone.normalizeEditablePhone({value,entry}),null);
        assert.equal(phone.normalizeEditablePhone({value,entry},"historical-lookup"),null);
      }
    }
    assert.equal(phone.sanitizeEditablePhoneDigits("abc(0912) 345-678.\\n₫１２٣"),"0912345678");
    assert.equal(phone.sanitizeEditablePhoneDigits("+84912345678"),"84912345678");
    assert.equal(phone.normalizeEditablePhone(ready("02412345678"),"historical-lookup"),"+842412345678");
    assert.equal(phone.normalizeEditablePhone(ready("0612345678"),"historical-lookup"),"+84612345678");
    assert.equal(phone.normalizeVietnamPhone("+842412345678"),"+842412345678");
  `],{encoding:"utf8"});
  assert.equal(result.status,0,result.stderr||result.stdout);
});
