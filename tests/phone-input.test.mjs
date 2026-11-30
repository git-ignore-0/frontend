import assert from "node:assert/strict";
import test from "node:test";
import {phoneHost,phoneNumbers,shippingModel} from "./helpers/phone-input-runtime.mjs";

test("PhoneInput uses the public native Foundation and VI/EN associated feedback",()=>{
  for(const [locale,invalid,required] of [["en","Invalid phone number","Enter a phone number"],["vi","Số điện thoại không hợp lệ","Nhập số điện thoại"]]){
    const host=phoneHost({locale,required:true,autoComplete:"shipping tel-national"}),input=host.render();
    assert.equal(input.type,"tel");assert.equal(input.inputMode,"numeric");assert.equal(input.placeholder,"0912345678");
    assert.equal(input.autoComplete,"shipping tel-national");assert.equal(input.required,true);assert.equal(input.maxLength,undefined);
    assert.equal(input["aria-invalid"],false);assert.equal(host.submit(true),null);
    host.event("onBlur");assert.equal(host.feedback,required);assert.equal(host.render()["aria-describedby"],"phone-feedback");
    host.change("0612345678");assert.equal(host.feedback,invalid);assert.equal(host.submit(true),null);
    host.change("0912345678");assert.equal(host.feedback,undefined);assert.equal(host.submit(true),"+84912345678");
  }
});

test("typing strips non-ASCII characters, maps selection, rejects overflow and allows clear",()=>{
  const host=phoneHost();host.change("0");assert.equal(host.input.value,"0");
  host.change("0912abc345678",{start:7,data:"abc"});assert.equal(host.input.value,"0912345678");assert.equal(host.input.selectionStart,4);
  host.change("09129345678",{start:5,data:"9"});assert.equal(host.input.value,"0912345678");assert.equal(host.input.selectionStart,4);
  assert.equal(host.state.entry,"rejected");assert.equal(host.submit(),null);
  host.change("0912x345678",{start:5,data:"x"});assert.equal(host.state.entry,"rejected");
  host.change("091234567",{inputType:"deleteContentBackward"});assert.equal(host.state.entry,"ready");assert.equal(host.submit(),null);
  host.change("",{inputType:"deleteContentForward"});assert.equal(host.input.value,"");assert.equal(host.submit(),"");assert.equal(host.submit(true),null);
});

test("an old formatted browser draft displays digits while its raw value still blocks submission",()=>{
  const host=phoneHost({state:{value:"abc(0912) 345-678",entry:"ready"}});host.render();
  assert.equal(host.input.value,"0912345678");assert.equal(host.submit(true),null);
  host.select();host.paste("0912345678");assert.equal(host.submit(true),"+84912345678");
});

test("domestic formatted pastes sanitize without truncation and preserve selection replacement",()=>{
  for(const text of ["0912 345 678","0912-345-678","(0912) 345 678","abc0912345678","0912345678\n"]){
    const host=phoneHost();assert.equal(host.paste(text),true);assert.equal(host.input.value,"0912345678");assert.equal(host.input.selectionStart,10);
  }
  const host=phoneHost({state:{value:"0912345678",entry:"ready"}});host.select(4,6);host.paste(" 9-8 ");
  assert.equal(host.input.value,"0912985678");assert.equal(host.input.selectionStart,6);
  host.select(4,4);host.paste("0");assert.equal(host.input.value,"0912985678");assert.equal(host.input.selectionStart,4);assert.equal(host.submit(true),null);
  for(const invalid of ["+84912985678","84912985678","letters only","１２٣"]){
    host.select();host.paste(invalid);assert.equal(host.input.value,"0912985678");assert.equal(host.input.selectionStart,0);assert.equal(host.input.selectionEnd,10);assert.equal(host.submit(true),null);
  }
  host.paste("0912985678");assert.equal(host.state.entry,"ready");assert.equal(host.submit(true),"+84912985678");
});

test("composition blocks Enter and parent submit, commits sanitized data, cancels and rejects on blur",()=>{
  const host=phoneHost({state:{value:"0912345678",entry:"ready"},required:true});host.select(2,5);
  host.event("onCompositionStart");assert.equal(host.state.entry,"composing");assert.equal(host.submit(true),null);
  host.change("09Tiế 09845678",{data:"Tiế 098"});assert.equal(host.input.value,"0912345678");
  assert.equal(host.key("Enter",{nativeEvent:{isComposing:true}}),true);assert.equal(host.entered,0);
  host.event("onCompositionEnd",{data:"Tiếng 098"});assert.equal(host.input.value,"0909845678");assert.equal(host.state.entry,"ready");
  host.key("Enter");assert.equal(host.entered,1);
  host.event("onCompositionStart");host.event("onCompositionEnd",{data:""});assert.equal(host.state.entry,"ready");
  host.event("onCompositionStart");host.event("onBlur");assert.equal(host.state.entry,"rejected");assert.equal(host.submit(true),null);
  host.event("onCompositionEnd",{data:"0912345678"});assert.equal(host.state.entry,"rejected");
  assert.equal(host.key("Enter",{keyCode:229}),true);
});

test("autofill, drop and history DOM changes share sanitization; locale and disabled props retain rejection",()=>{
  const host=phoneHost({state:{value:"0912345678",entry:"ready"}});
  host.change("+84 912-345-678");assert.equal(host.state.entry,"rejected");assert.equal(host.input.value,"0912345678");
  host.setProps({locale:"vi",disabled:true});assert.equal(host.feedback,"Số điện thoại không hợp lệ");assert.equal(host.render().disabled,true);assert.equal(host.submit(),null);
  host.setProps({disabled:false});host.change("082-345-6789",{inputType:"insertFromDrop",data:"082-345-6789"});assert.equal(host.input.value,"0823456789");
  assert.equal(host.key("z",{ctrlKey:true}),false);host.change("0912345678",{inputType:"historyUndo"});assert.equal(host.state.value,"0912345678");
  assert.equal(host.key("z",{metaKey:true,shiftKey:true}),false);host.change("0823456789",{inputType:"historyRedo"});assert.equal(host.state.value,"0823456789");
  host.setProps({error:"Backend phone error"});assert.equal(host.feedback,"Backend phone error");
});

test("historical lookup accepts existing landlines and contact prefixes through the same controlled component",()=>{
  const host=phoneHost({mode:"historical-lookup"});host.paste("(024) 1234 5678");assert.equal(host.input.value,"02412345678");assert.equal(host.submit(true),"+842412345678");
  host.select();host.paste("0612345678");assert.equal(host.submit(true),"+84612345678");
  host.select();host.paste("024123456789");assert.equal(host.input.value,"0612345678");assert.equal(host.submit(true),null);
  host.select();host.paste("letters");assert.equal(host.state.entry,"rejected");
});

test("Store guest submission uses the common entry state and sends only canonical domain fields",()=>{
  const areas=[{code:"66",name:"Tỉnh",wards:[{code:"1",name:"Phường",shippingFeeVnd:"0"}]}];
  const draft={name:" An ",phone:"0912345678",provinceCode:"66",wardCode:"1",address:" Số 12 "};
  const valid=shippingModel.reviewGuestBuyer(draft,areas);assert.equal(valid.value.phone,"+84912345678");assert.equal("phoneEntry" in valid.value,false);
  for(const phoneEntry of ["rejected","composing"]){
    assert.equal(shippingModel.reviewGuestBuyer({...draft,phoneEntry},areas).complete,false);
    assert.equal(shippingModel.reviewGuestBuyer(JSON.parse(JSON.stringify({...draft,phoneEntry})),areas).complete,false);
  }
  for(const phone of ["0612345678","02412345678","+84912345678"]){assert.equal(shippingModel.reviewGuestBuyer({...draft,phone},areas).complete,false);}
  // Account address editing does not edit identity phone and preserves its stored contact domain.
  const stored=shippingModel.reviewShippingAddress({...draft,phone:"02412345678"},areas,{requireContact:false});assert.equal(stored.value.phone,"+842412345678");
  assert.equal(phoneNumbers.formatVietnamPhone(" legacy contact ")," legacy contact ");assert.equal(phoneNumbers.normalizeTelephoneNumber("+1 (202) 555-0123"),"+12025550123");
});
