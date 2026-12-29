import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import vm from "node:vm";

const ts=createRequire(import.meta.url)("typescript");
const jsx={jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props})};
function load(path,stubs={}){
  const source=readFileSync(new URL(`../../${path}`,import.meta.url),"utf8"),exports={};
  const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  vm.runInNewContext(code,{exports,InputEvent:NativeInputEvent,require:name=>{
    if(name in stubs)return stubs[name];
    throw Error(`Unexpected phone test import ${name}`);
  }});
  return exports;
}
class NativeInputEvent{constructor(data){this.data=data;}}
export const phoneNumbers=load("src/lib/phone-number.ts");
export const shippingModel=load("src/account/shipping-address-model.ts",{"../lib/phone-number.ts":phoneNumbers});
export const nodes=node=>node&&typeof node==="object"?[node,...[node.props?.children].flat(Infinity).flatMap(nodes)]:[];

/** Runs actual controlled handlers against a DOM-shaped input, without claiming browser editing fidelity. */
export function phoneHost(initial={}){
  let props={locale:"en",state:{value:"",entry:"ready"},...initial},cursor=0,tree;
  const hooks=[];
  const react={
    useId:()=>"phone-feedback",
    useState(value){const index=cursor++;if(!(index in hooks))hooks[index]=value;return [hooks[index],next=>{hooks[index]=next;}];},
    useRef(value){return hooks[cursor++]??={current:value};},
  };
  const entry=load("src/ui/shared/usePhoneEntry.ts",{"react":react,"@/lib/phone-number":phoneNumbers});
  const {PhoneInput}=load("src/components/PhoneInput.tsx",{"react":react,"react/jsx-runtime":jsx,"@/components/UI":{FormInput:"input"},"@/ui/shared/usePhoneEntry":entry,"@/data/phone-copy":load("src/data/phone-copy.ts")});
  const input={value:props.state.value,selectionStart:props.state.value.length,selectionEnd:props.state.value.length,setSelectionRange(start,end){this.selectionStart=start;this.selectionEnd=end;}};
  const render=()=>{
    cursor=0;tree=PhoneInput({...props,onChange:state=>{props={...props,state};}});
    const rendered=nodes(tree).find(node=>node.type==="input").props;
    input.value=rendered.value;
    return rendered;
  };
  function event(name,extra={}){
    let prevented=false;
    render()[name]({currentTarget:input,preventDefault(){prevented=true;},...extra});
    render();return prevented;
  }
  return {
    input,render,event,
    get state(){return props.state;},
    get feedback(){render();return nodes(tree).find(node=>node.type==="span")?.props.children;},
    setProps(next){props={...props,...next};render();},
    select(start=0,end=input.value.length){input.setSelectionRange(start,end);},
    change(value,{start=value.length,end=start,data=null,inputType}={}){
      input.value=value;input.setSelectionRange(start,end);
      // Do not render before dispatch: the changed DOM value is the event's input.
      cursor=0;const handler=nodes(PhoneInput({...props,onChange:state=>{props={...props,state};}})).find(node=>node.type==="input").props.onChange;
      handler({currentTarget:input,nativeEvent:Object.assign(new NativeInputEvent(data),{inputType})});render();
    },
    paste(text){return event("onPaste",{clipboardData:{getData:()=>text}});},
    key(key,extra={}){return event("onKeyDown",{key,nativeEvent:{},...extra});},
    submit(required=false,mode=props.mode){return phoneNumbers.isEditablePhoneValid(props.state,required,mode)?phoneNumbers.normalizeEditablePhone(props.state,mode)??"":null;},
  };
}
