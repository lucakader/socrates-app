import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {makeRequest,applyTurn,newSession} from '../web/tutor.mjs';
import {complete} from '../web/provider.mjs';

const topic={title:'Reading a map',skills:['Compass directions']};
const fresh=()=>newSession(topic,null);
const reply=(overrides={})=>({reply:'What would you check next?',phase:'diagnostic',outline:['Compass directions'],focus:'Compass directions',
  assessedSkill:'Compass directions',outcome:'recall',proposedLevel:2,notes:'Asked about compass directions.',...overrides});
test('each request includes the bundled instructions, learner context, recent turns and latest answer once',async()=>{
  const skill=await readFile(new URL('../skills/socratic-tutor/SKILL.md',import.meta.url),'utf8');
  const s=fresh();s.notes='Mixes up east and west.';s.messages=Array.from({length:40},(_,i)=>({role:i%2?'assistant':'user',text:'turn '+i}));
  const req=makeRequest(skill,topic,s,'I would look for the north arrow.','answer','openai/gpt-4.1-mini');
  assert.ok(req.messages[0].content.startsWith(skill));
  assert.ok(req.messages[1].content.includes(s.notes));assert.equal(req.messages.length,21);
  assert.equal(req.messages[2].content,'turn 22');assert.equal(req.messages.at(-1).content,'I would look for the north arrow.');
});
test('counts independent evidence across turns, ignores hints, limits teaching-phase gains',()=>{
  let s=applyTurn(fresh(),reply(), 'Begin.', 'start');assert.equal(s.skills[0].checks,0);
  s=applyTurn(s,reply({outcome:'independent'}),'First answer','answer');assert.equal(s.skills[0].level,0);
  s=applyTurn(s,reply(),'Hint','hint');assert.equal(s.skills[0].checks,1);
  s=applyTurn(s,reply({phase:'practice'}),'Independent recall','answer');assert.equal(s.skills[0].level,2);
  s=applyTurn(s,reply({outcome:'independent',phase:'practice',proposedLevel:5}),'Example','answer');
  s=applyTurn(s,reply({phase:'practice',proposedLevel:5}),'Recall','answer');assert.equal(s.skills[0].level,3);
});
test('rejects malformed state and preserves the prior transcript',()=>{
  const s=fresh();assert.throws(()=>applyTurn(s,reply({outline:['Other']}),'x','answer'));
  assert.throws(()=>applyTurn(s,reply({proposedLevel:9}),'x','answer'));
  assert.deepEqual(s.messages,[]);assert.equal(s.skills[0].level,0);
});
test('old conversations, drafts and placements survive the move to live tutoring',()=>{
  const s=newSession(topic,{map:{subskills:[{name:'Compass directions',level:2}]},draft:'My draft',
    messages:[{role:'tutor',text:'Context',question:'Why?'},{role:'user',text:'My answer'}]});
  assert.equal(s.draft,'My draft');assert.equal(s.skills[0].level,2);assert.equal(s.messages[0].text,'Context\n\nWhy?');
});
test('mock provider exercises the production request, structured reply, and quota error',async t=>{
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    assert.equal(url,'https://openrouter.ai/api/v1/chat/completions');assert.equal(options.headers.Authorization,'Bearer test-only');
    const request=JSON.parse(options.body);assert.equal(request.response_format.json_schema.strict,true);
    return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify(reply())}}]});
  });
  const original=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage');
  Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{getItem:()=> 'test-only'}});
  try {
    const s=fresh(); const request=makeRequest('Tutor instructions',topic,s,'How do I find north?','answer','openai/gpt-4.1-mini');
    const result=applyTurn(s,await complete(request,new AbortController().signal),'How do I find north?','answer');
    assert.equal(result.messages.at(-1).text,reply().reply);
    globalThis.fetch.mock.mockImplementation(async()=>new Response(null,{status:429}));
    await assert.rejects(complete(request,new AbortController().signal),/rate limited/);
  } finally {
    if(original) Object.defineProperty(globalThis,'sessionStorage',original); else delete globalThis.sessionStorage;
  }
});
