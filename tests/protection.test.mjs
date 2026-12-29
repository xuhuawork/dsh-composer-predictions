import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateDraftClick,extractRecentConversation} from '../lib/core.js';

test('unreadable and whitespace-only drafts are not empty',()=>{
  const click=currentDraft=>evaluateDraftClick({currentDraft,targetPrompt:'验证',targetId:1});
  for(const value of [null,undefined,{},42]) assert.equal(click(value).action,'noop');
  assert.equal(click(' \r\n ').action,'confirm');
});
test('confirmation binds exact text and item',()=>{
  const args={currentDraft:' x',targetPrompt:'验证',targetId:1};
  const {armed}=evaluateDraftClick(args);
  for(const change of [{currentDraft:'x'},{targetPrompt:'测试'}]) assert.equal(evaluateDraftClick({...args,armed,...change}).action,'confirm');
});
test('empty attachment-only turn followed by empty stop cannot reuse old assistant',()=>{
 const history=[{type:'assistant/message',data:{content:'old'}},{type:'user/message',data:{content:[{type:'image'}]}},{type:'assistant/message',data:{content:[{type:'reasoning',text:'hidden'}]}}];
 assert.equal(extractRecentConversation(history).eligible,false);
 history.push({type:'assistant/message',data:{content:'partial'}});
 assert.equal(extractRecentConversation(history).eligible,true);
});
