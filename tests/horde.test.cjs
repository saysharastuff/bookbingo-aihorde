const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Client,parseChallenges,selectModels}=require('../horde.js');
const card=()=>Object.fromEntries(Array.from({length:24},(_,i)=>[String(i+1),'Challenge '+(i+1)]));
const worker={online:true,maintenance_mode:false,max_length:512,max_context_length:2048,models:['current-instruct-model'],performance:'100 tokens per second'};
const reply=(body,status=200)=>({ok:status<400,status,json:async()=>body});
function fakeApi(texts=[JSON.stringify(card())],statusOverrides={}) {
  const calls=[];let attempts=0;
  const fetchImpl=async(url,options)=>{
    calls.push({url,options});
    if(options.method==='DELETE')return reply({});
    if(url.endsWith('/workers?type=text'))return reply([worker]);
    if(url.endsWith('/generate/text/async')){attempts++;return reply({id:'test-job-'+attempts});}
    return reply({done:true,generations:[{text:texts[Math.min(attempts-1,texts.length-1)],model:'current-instruct-model'}],...statusOverrides});
  };
  return {calls,fetchImpl,get attempts(){return attempts;}};
}
test('requires exactly 24 unique, nonempty, numbered strings',()=>{
 assert.equal(parseChallenges(JSON.stringify(card())).length,24);
 assert.equal(parseChallenges('```json\n'+JSON.stringify(card())+'\n```').length,24);
 for(const value of [null,[],{}, {...card(),25:'extra'},{...card(),1:null},{...card(),1:''},{...card(),1:123},{...card(),1:'Challenge 2'},{...card(),'1x':'bad',1:undefined}])assert.throws(()=>parseChallenges(JSON.stringify(value)));
 assert.throws(()=>parseChallenges('{bad'));
});
test('selects currently capable workers without the old model-name allowlist',()=>{
 const names=selectModels([worker,{...worker,online:false,models:['offline']},{...worker,max_length:100,models:['short']},{...worker,max_context_length:100,models:['short-context']},{...worker,models:['new-model-family'],performance:'2 tokens per second'}]);
 assert.deepEqual(names,['current-instruct-model','new-model-family']);
 assert.throws(()=>selectModels(undefined));
});
test('successful generation uses one job and returns a validated card',async()=>{
 const api=fakeApi();const client=new Client({fetchImpl:api.fetchImpl});
 const result=await client.generate('A test prompt');
 assert.equal(result.challenges.length,24);assert.equal(result.attempts,1);
 assert.equal(api.attempts,1);
 const post=api.calls.find(c=>c.options.method==='POST');
 assert.equal(post.options.headers.Apikey,'0000000000');
 assert.deepEqual(JSON.parse(post.options.body).models,['current-instruct-model']);
});
test('invalid model output retries at most three times',async()=>{
 const api=fakeApi(['not JSON']);const client=new Client({fetchImpl:api.fetchImpl});
 await assert.rejects(client.generate('A test prompt'),/three attempts/);
 assert.equal(api.attempts,3);
});
test('a later valid retry succeeds',async()=>{
 const api=fakeApi(['not JSON',JSON.stringify(card())]);const result=await new Client({fetchImpl:api.fetchImpl}).generate('A test prompt');
 assert.equal(result.attempts,2);
});
test('unavailable workers and HTTP errors are actionable',async()=>{
 await assert.rejects(new Client({fetchImpl:async()=>reply([])}).generate('test'),/No compatible/);
 await assert.rejects(new Client({fetchImpl:async()=>reply({},429)}).generate('test'),/Wait a minute/);
});
test('a faulted job is cleaned up',async()=>{
 const api=fakeApi([],{faulted:true});await assert.rejects(new Client({fetchImpl:api.fetchImpl}).generate('test'),/could not finish/);
 assert.equal(api.calls.filter(c=>c.options.method==='DELETE').length,1);
});
test('cancellation stops polling and attempts to cancel the remote job',async()=>{
 const api=fakeApi([],{done:false});const controller=new AbortController();
 const client=new Client({fetchImpl:api.fetchImpl,onProgress:t=>{if(t.startsWith('Waiting'))controller.abort();}});
 await assert.rejects(client.generate('test',{signal:controller.signal}),{name:'AbortError'});
 assert.equal(api.calls.filter(c=>c.options.method==='DELETE').length,1);
});
test('overall wait timeout cancels a pending job',async()=>{
 const api=fakeApi([],{done:false});const client=new Client({fetchImpl:api.fetchImpl,maxWaitMs:15,pollMs:2});
 await assert.rejects(client.generate('test'),/wait limit/);
 assert.equal(api.calls.filter(c=>c.options.method==='DELETE').length,1);
});
test('each network request has its own timeout',async()=>{
 const fetchImpl=async(_,options)=>new Promise((resolve,reject)=>options.signal.addEventListener('abort',()=>reject(Error('aborted'))));
 await assert.rejects(new Client({fetchImpl,requestTimeoutMs:10}).generate('test'),/request timed out/);
});
