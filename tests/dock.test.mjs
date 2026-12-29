import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

// Execute the shipped ModuleLoader entry. No installed browser or DSH peers
// needed for these checks; actual React/DOM integration is a separate gate.
async function fixture(policy='multi') {
  let Bar, render, hooks=[], index=0, effects=[], tree, props;
  const editor={isConnected:true,closest:()=>null,querySelector:()=>null,
    ownerDocument:{querySelectorAll:()=>[]},focus(){}};
  const root={isConnected:true,closest:()=>({querySelectorAll:()=>[editor]})};
  editor.closest=selector=>selector==='[data-composer-seat]' ? seat : null;
  const seat=root.closest(); root.closest=()=>seat;
  const state={draft:'',draftRev:0,phase:'plain',attachmentIds:[],occurrences:[]};
  const calls=[];
  const react={
    useId:()=> 'fixture',
    useState(init){const i=index++;if(!(i in hooks))hooks[i]=typeof init==='function'?init():init;
      return [hooks[i],value=>{hooks[i]=value}];},
    useRef(value){const i=index++;return hooks[i]??={current:value}},
    useLayoutEffect(fn,deps){const i=index++;const old=hooks[i];
      if(!old || deps.some((x,k)=>!Object.is(x,old.deps[k]))) effects.push(()=>{old?.cleanup?.();hooks[i]={deps,cleanup:fn()}})},
  };
  const jsx=(type,attrs)=>typeof type==='function'?type(attrs):attrs;
  const modules={react,'react/jsx-runtime':{jsx,jsxs:jsx},zod:{}};
  const actions={captureInsertion:()=>({draftRev:state.draftRev}),setDraft(text){calls.push(text);state.draft=text;state.draftRev++}};
  const ctx={inject(_,fn){fn(ctx);return {dispose(){}}},remote:{$mount:()=>()=>{}},
    slots:{inject(_,fn){fn()},register(_,component){Bar=component}}};
  let api,now=0;
  const window={__ModuleLoader__:{load(spec){api=spec.factory(key=>modules[key])}}};
  runInNewContext(readFileSync(new URL('../lib/client.js',import.meta.url),'utf8'),{
    window,navigator:{language:'en'},localStorage:{getItem:k=>k.endsWith(':policy')?policy:null},
    document:{createElement:()=>({dataset:{}}),head:{appendChild(){}}},performance:{now:()=>now},
    AbortController,ResizeObserver:class {observe(){} disconnect(){}},setTimeout:(fn,ms)=>{if(ms===60)fn()},clearTimeout(){},
  });
  await api.apply(ctx);
  props={sessionId:'A',useInput:f=>f(state),inputActions:actions,useSession:f=>f({running:false}),
    generate:async()=>({eligible:true,suggestions:['甲','Beta','丙','D'].map(prompt=>({prompt}))})};
  render=()=>{
    index=0;effects=[];tree=Bar(props);tree.ref.current=root;
    for(const effect of effects)effect();
    return tree.children.children.at(-1).children;
  };
  render();await Promise.resolve();await Promise.resolve();
  const click=i=>{render()[i].children.onClick({currentTarget:{}});render()};
  return {render,click,state,calls,actions,tick:ms=>{now+=ms}};
}

test('shipped dock: three prompts; toggling any order restores exact original',async()=>{
  const {render,click,state}=await fixture();assert.equal(render().length,3);
  for(const original of ['甲',' 甲\r\n\r\n','Beta\r','\t ','','甲\n甲']){
    state.draft=original;state.draftRev++;click(0);assert(state.draft.startsWith(original)&&state.draft.length>original.length);
    click(1);click(0);assert(state.draft.endsWith('Beta'));click(1);assert.equal(state.draft,original);
  }
});
test('shipped dock: same-text edit releases deletion rights; bad reads and failed writes do not restore them',async()=>{
  const {click,state,actions,calls}=await fixture();click(0);state.draftRev++;click(0);assert.equal(state.draft,'甲\n甲');
  const original=state.draft;state.draft=undefined;click(0);state.draft=original;
  const write=actions.setDraft;actions.setDraft=()=>{throw Error()};click(0);assert.equal(calls.length,2);
  actions.setDraft=write;click(0);assert.equal(state.draft,'甲\n甲\n甲');
});
test('shipped dock: live revision and phase guard every policy',async()=>{
  for(const policy of ['multi','confirm','replace']){
    const {click,state,calls,actions}=await fixture(policy);
    for(const key of ['attachmentIds','occurrences']){state[key]=['token'];click(0);state[key]=[]}
    state.phase='busy';click(0);state.phase='plain';actions.captureInsertion=()=>({draftRev:99});click(0);
    assert.deepEqual(calls,[]);
  }
});
test('shipped dock: same draft, action and strict confirmation deadline',async()=>{
  const {click,state,tick,calls}=await fixture('confirm');state.draft=' ';
  click(0);tick(5000);click(0);click(1);state.draftRev++;click(1);assert.equal(calls.length,0);
  click(1);assert.equal(state.draft,'Beta');
});
