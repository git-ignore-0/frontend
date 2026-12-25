import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import test from 'node:test';
const ts=createRequire(import.meta.url)('typescript');
const nodes=t=>!t||typeof t!=='object'?[]:[t,...[t.props?.children].flat(Infinity).flatMap(nodes)];
function harness(file,context,extra={}){
 let index=0;const states=[],deps=[];let effects=[];
 const react={useState(initial){const i=index++;if(!(i in states))states[i]=typeof initial==='function'?initial():initial;return [states[i],v=>states[i]=typeof v==='function'?v(states[i]):v]},useRef(v){const i=index++;return states[i]??={current:v}},useMemo(fn){index++;return fn()},useId(){index++;return 'id'},useSyncExternalStore(_s,get){index++;return get()},useEffect(fn,next){const i=index++;if(!deps[i]||next.some((v,n)=>v!==deps[i][n])){deps[i]=next;effects.push(fn)}}};
 const exports={},jsx=(type,props)=>({type,props});
 const source=readFileSync(new URL('../'+file,import.meta.url),'utf8');
 vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText,{exports,window:{location:{origin:'https://example.test'},matchMedia:()=>({matches:false})},navigator:{},require(name){if(name==='react')return react;if(name==='react/jsx-runtime')return {jsx,jsxs:jsx};if(name==='@/state/NFVContext')return {useNFV:()=>context};if(name==='@/components/UI')return {Button:'Button'};if(name==='@/data/account-copy')return {copyText:(_l,k)=>k};return extra[name]??{}}});
 return {render(name,props){index=0;const tree=exports[name](props);const pending=effects;effects=[];pending.forEach(fn=>fn());return tree}};
}
test('share overlay closes on pane hide and stays closed when returning',()=>{
 const h=harness('src/components/account/ReferralShareDialog.tsx',{},{'@/account/referral-share':{buildReferralUrl:()=>'/ref/code',messageWithReferralUrl:()=>'',buildReferralShareTargets:()=>({})}});
 const render=active=>h.render('ReferralShareDialog',{active,code:'ABCDEF2345',locale:'vi'});
 nodes(render(true)).find(n=>n.type==='Button'&&n.props?.onClick).props.onClick({currentTarget:{}});
 assert.ok(nodes(render(true)).some(n=>n.props?.className==='referral-share-dialog'));
 assert.ok(!nodes(render(false)).some(n=>n.props?.className==='referral-share-dialog'));
 assert.ok(!nodes(render(true)).some(n=>n.props?.className==='referral-share-dialog'));
});
