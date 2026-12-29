// Run with DSH peer dependencies installed: node --test tests/windows.integration.mjs
import Service from '../lib/index.js';
import test from 'node:test';
import assert from 'node:assert/strict';
const events = n => [{type:'assistant/message',seq:n,data:{content:`turn ${n}`}}];
function fixture(hot) {
  const gate=Promise.withResolvers(), stream=Promise.withResolvers();
  const s={hot,reads:0,calls:0,disposed:0,gate,stream};
  const ctx={sessions:{get:()=>s.hot ? events(2) : null},sessionQuery:{async observeSession(id,{signal}){
    s.reads++; s.signal=signal; await gate.promise; // Deliberately ignore cancellation.
    return {events:events(1),dispose(){s.disposed++}};
  }},llm:{async prepareCall(config,signal){s.calls++;s.modelSignal=signal;return {config,async *stream(){await stream.promise;yield {type:'text-delta',index:0,text:'[{"prompt":"Review"}]'}}}}}};
  s.svc=Object.assign(Object.create(Service.prototype),{ctx,_config:{provider:'local-fixture',model:'scripted',maxMessages:6,maxInputChars:12000,maxOutputTokens:512,timeoutMs:30000},_cache:new Map(),_inFlight:new Map(),_reads:new Map()});
  s.gen=c=>s.svc.generate({sessionId:'A'},c?.signal);
  return s;
}
for(const hot of [false,true]) for(const exit of ['none','first','second','both','dispose']) test(`${hot?'hot':'cold'} exit=${exit}`,async()=>{
  const s=fixture(hot),a=new AbortController(),b=new AbortController();
  const pending=Promise.allSettled([s.gen(a),s.gen(b)]);
  if(['first','both'].includes(exit))a.abort();
  if(['second','both'].includes(exit))b.abort();
  if(exit==='dispose')s.svc._evictSession('A');
  const gone=['both','dispose'].includes(exit);
  const aborted=(hot?s.modelSignal:s.signal).aborted;
  s.gate.resolve();s.stream.resolve();const results=await pending;
  for(const [i,c] of [a,b].entries()){
    if(gone||c.signal.aborted)assert.equal(results[i].status,'rejected');
    else assert.equal(results[i].value?.suggestions[0]?.prompt,'Review');
  }
  assert.equal(aborted,gone);assert.equal(s.calls,!hot&&gone?0:1);
  assert.equal(s.reads,hot?0:1);assert.equal(s.disposed,s.reads);
  assert.equal(s.svc._cache.size,gone?0:1);assert.equal(s.svc._reads.size+s.svc._inFlight.size,0);
});
test('late cold observation cannot supersede a hot turn',async()=>{
  const s=fixture(false); const stale=Promise.allSettled([s.gen(),s.gen()]);s.hot=true;
  const current=s.gen();s.gate.resolve();s.stream.resolve();
  assert((await stale).every(x=>x.status==='rejected'));assert.equal((await current).suggestions.length,1);
  assert.equal(s.calls,1);assert.equal(s.svc._cache.size,1);assert.equal(s.disposed,1);
});

test('a later user-only turn invalidates an unfinished prediction', async () => {
  const s = fixture(true);
  const old = s.gen();
  s.svc.ctx.sessions.get = () => [...events(2), {type:'user/message',seq:3,data:{content:'new'}}];
  assert.equal((await s.gen()).eligible, false);
  s.stream.resolve();
  await assert.rejects(old);
  assert.equal(s.svc._cache.size, 0);
});

const diagnostic = () => Object.assign(Error('private diagnostic'), {
  isDSHRemoteError: true, code: 'composerPredictions/failed', details: {raw: 'private diagnostic'},
});
function fixed(kind) {
  const messages = { failed: 'Prediction generation failed', cancelled: 'Prediction cancelled', timeout: 'Prediction timed out' };
  return error => {
    assert.equal(error.isDSHRemoteError, true);
    assert.equal(error.code, `composerPredictions/${kind}`);
    assert.equal(error.message, messages[kind]);
    assert.deepEqual(error.details, {});
    assert.equal(error.cause, undefined);
    return true;
  };
}
function empty({svc}) {
  assert.deepEqual([svc._reads.size, svc._inFlight.size, svc._cache.size], [0, 0, 0]);
}
for (const stage of ['prepare', 'stream']) for (const superseded of [false, true]) {
  test(`${stage} diagnostic, superseded=${superseded}, caller still online`, async () => {
    const s = fixture(true), caller = new AbortController(), entered = Promise.withResolvers();
    async function fail() { entered.resolve(); await s.gate.promise; throw diagnostic(); }
    s.svc.ctx.llm.prepareCall = stage === 'prepare' ? fail : async config => ({config, async *stream() { await fail(); }});
    const old = s.gen(caller);
    await entered.promise;
    if (superseded) {
      s.svc.ctx.sessions.get = () => [...events(2), {type:'user/message',seq:3,data:{content:'new'}}];
      assert.equal((await s.gen()).eligible, false);
    }
    s.gate.resolve();
    await assert.rejects(old, fixed(superseded ? 'cancelled' : 'failed'));
    assert.equal(caller.signal.aborted, false);
    empty(s);
  });
}
for (const stage of ['hot', 'cold', 'disposed', 'caller', 'route']) {
  test(`read and cancellation diagnostics: ${stage}`, async () => {
    const s = fixture(stage === 'hot' || stage === 'route'), caller = new AbortController();
    const fail = () => { throw diagnostic(); };
    if (stage === 'hot') s.svc.ctx.sessions.get = fail;
    if (stage === 'route') s.svc.ctx.agentDefaultModel = {currentSelection: fail};
    if (stage === 'caller') caller.abort(diagnostic());
    const pending = s.gen(caller);
    if (stage === 'disposed') s.svc._evictSession('A');
    if (s.reads) s.gate.reject(diagnostic());
    await assert.rejects(pending, fixed(['disposed','caller'].includes(stage) ? 'cancelled' : 'failed'));
    empty(s);
  });
}
test('not found stays ineligible; cleanup failure cannot override cancellation', async () => {
  const s = fixture(false);
  s.svc.ctx.sessionQuery.observeSession = async () => { throw {code:'SESSION_QUERY_SESSION_NOT_FOUND'}; };
  assert.equal((await s.gen()).eligible, false);
  s.svc.ctx.sessionQuery.observeSession = () => s.gate.promise;
  const caller = new AbortController(), pending = s.gen(caller);
  caller.abort(diagnostic());
  s.gate.resolve({events:events(1), dispose() { s.disposed++; throw diagnostic(); }});
  await assert.rejects(pending, fixed('cancelled'));
  assert.equal(s.disposed, 1);
  empty(s);
});
test('synchronous missing read and rejected async disposal stay ineligible', async () => {
  const s = fixture(false);
  s.svc.ctx.sessionQuery.observeSession = () => { throw {code:'SESSION_QUERY_SESSION_NOT_FOUND'}; };
  assert.equal((await s.gen()).eligible, false);
  s.svc.ctx.sessionQuery.observeSession = async () => ({
    events: [], async [Symbol.dispose]() { s.disposed++; throw diagnostic(); },
  });
  assert.equal((await s.gen()).eligible, false);
  assert.equal(s.disposed, 1);
  empty(s);
});
test('late provider failure after deadline is a fixed timeout', async () => {
  const s = fixture(true);
  s.svc._config.timeoutMs = 5;
  s.svc.ctx.llm.prepareCall = async () => {
    await new Promise(resolve => setTimeout(resolve, 30));
    throw diagnostic();
  };
  await assert.rejects(s.gen(), fixed('timeout'));
  empty(s);
});
