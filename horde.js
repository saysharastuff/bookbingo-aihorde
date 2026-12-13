/* AI Horde request handling, shared by the browser and automated checks. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BookBingoHorde = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const API_BASE = 'https://stablehorde.net/api/v2';
  const ANONYMOUS_KEY = '0000000000';
  const CLIENT_AGENT = 'BookBingo:1.1:github.com/saysharastuff/bookbingo-aihorde';

  function parseChallenges(text) {
    if (typeof text !== 'string') throw new Error('The model returned no text.');
    const clean = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    const value = JSON.parse(clean);
    if (!value || Array.isArray(value) || typeof value !== 'object' || Object.keys(value).length !== 24) throw new Error('Expected exactly 24 challenges.');
    const result = [];
    for (let i = 1; i <= 24; i++) {
      if (!Object.hasOwn(value, String(i)) || typeof value[i] !== 'string') throw new Error('Expected numbered text challenges from 1 to 24.');
      const challenge = value[i].trim().replace(/\//g, ' or ').replace(/\s+/g, ' ');
      if (!challenge || challenge.length > 80) throw new Error('Challenges must be short, nonempty text.');
      result.push(challenge);
    }
    if (new Set(result.map(s => s.toLocaleLowerCase('en-US'))).size !== 24) throw new Error('Challenges must be unique.');
    return result;
  }

  function selectModels(workers) {
    if (!Array.isArray(workers)) throw new Error('AI Horde returned an unexpected worker list.');
    const eligible = workers.filter(w => w.online === true && w.maintenance_mode === false && w.max_length >= 512 && w.max_context_length >= 1024 && Array.isArray(w.models) && w.models.length);
    eligible.sort((a,b) => (parseFloat(b.performance)||0) - (parseFloat(a.performance)||0));
    // Prefer instruction/chat families when available; do not freeze a list of old model names.
    const names = eligible.flatMap(w => w.models).filter(n => typeof n === 'string' && n.length);
    const preferred = names.filter(n => /instruct|chat|qwen|llama|mistral|gemma/i.test(n));
    return [...new Set([...preferred, ...names])];
  }

  function abortError() { const error = new Error('Generation cancelled.'); error.name = 'AbortError'; return error; }
  function checkSignal(signal) { if (signal?.aborted) throw abortError(); }
  function wait(ms, signal) {
    return new Promise((resolve,reject) => {
      checkSignal(signal);
      const cancelled = () => { clearTimeout(timer); reject(abortError()); };
      const timer = setTimeout(() => { signal?.removeEventListener('abort',cancelled); resolve(); },ms);
      signal?.addEventListener('abort',cancelled,{once:true});
    });
  }

  class Client {
    constructor({apiKey=ANONYMOUS_KEY, fetchImpl=(url,options)=>globalThis.fetch(url,options), onProgress=()=>{}, pollMs=2000, maxWaitMs=300000, requestTimeoutMs=20000, maxAttempts=3} = {}) {
      this.apiKey=apiKey || ANONYMOUS_KEY; this.fetchImpl=fetchImpl;
      this.onProgress=onProgress; this.pollMs=pollMs; this.maxWaitMs=maxWaitMs;
      this.requestTimeoutMs=requestTimeoutMs; this.maxAttempts=maxAttempts;
    }
    async request(path, {method='GET', body, signal, timeoutMs=this.requestTimeoutMs} = {}) {
      checkSignal(signal);
      const controller=new AbortController();
      const cancel=()=>controller.abort();
      signal?.addEventListener('abort',cancel,{once:true});
      const timer=setTimeout(cancel,timeoutMs);
      try {
        const response=await this.fetchImpl(API_BASE+path,{method,signal:controller.signal,headers:{Accept:'application/json',Apikey:this.apiKey,'Client-Agent':CLIENT_AGENT,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
        let data;
        try { data=await response.json(); } catch (_) { throw new Error('AI Horde returned an unreadable response. Please try again later.'); }
        if (!response.ok) {
          if (response.status===429) throw new Error('AI Horde is limiting requests. Wait a minute before trying again.');
          throw new Error(`AI Horde request failed (${response.status}). ${typeof data.message==='string'?data.message:''}`.trim());
        }
        checkSignal(signal);
        return data;
      } catch (error) {
        if (signal?.aborted) throw abortError();
        if (controller.signal.aborted) throw new Error('The AI Horde request timed out. Please try again.');
        throw error;
      } finally { clearTimeout(timer); signal?.removeEventListener('abort',cancel); }
    }
    async cancelJob(id) {
      if (!id) return;
      try { await this.request('/generate/text/status/'+encodeURIComponent(id),{method:'DELETE',timeoutMs:5000}); }
      catch (_) { /* Local cancellation still succeeds if the service is unreachable. */ }
    }
    async generate(prompt, {signal} = {}) {
      let jobId=null;
      const controller=new AbortController();
      const externalCancel=()=>controller.abort();
      checkSignal(signal); signal?.addEventListener('abort',externalCancel,{once:true});
      let timedOut=false;
      const timer=setTimeout(()=>{timedOut=true;controller.abort();},this.maxWaitMs);
      try {
        this.onProgress('Finding an available volunteer text model…');
        const models=selectModels(await this.request('/workers?type=text',{signal:controller.signal}));
        if (!models.length) throw new Error('No compatible text models are available right now. Please try again later.');
        for (let attempt=1; attempt<=this.maxAttempts; attempt++) {
          checkSignal(controller.signal);
          const model=models[(attempt-1)%models.length];
          this.onProgress(`Requesting a card (attempt ${attempt} of ${this.maxAttempts})…`);
          const submitted=await this.request('/generate/text/async',{method:'POST',signal:controller.signal,body:{prompt,models:[model],params:{n:1,max_context_length:1024,max_length:512,temperature:0.7,top_k:40,top_p:0.92,rep_pen:1.1},use_default_badwordsids:true}});
          if (typeof submitted.id!=='string' || !submitted.id) throw new Error('AI Horde did not return a generation ID. Please try again.');
          jobId=submitted.id;
          while (true) {
            const status=await this.request('/generate/text/status/'+encodeURIComponent(jobId),{signal:controller.signal});
            if (status.faulted) throw new Error('The volunteer worker could not finish this request. Please try again.');
            if (status.done) {
              jobId=null;
              try { return {challenges:parseChallenges(status.generations?.[0]?.text),model:status.generations?.[0]?.model || model,attempts:attempt}; }
              catch (error) {
                if (attempt===this.maxAttempts) throw new Error('The models did not return a valid set of 24 challenges after three attempts. Please try again.');
                this.onProgress('The response was not a valid bingo card. Trying another request…');
                break;
              }
            }
            const queue=Number.isFinite(status.queue_position)?` Queue position: ${status.queue_position}.`:'';
            const estimate=status.wait_time>0?` Estimated wait: ${Math.ceil(status.wait_time)} seconds.`:'';
            this.onProgress('Waiting for volunteer compute.'+queue+estimate);
            await wait(this.pollMs,controller.signal);
          }
        }
      } catch (error) {
        if (timedOut) throw new Error('The queue wait limit was reached. Please try again later.');
        throw error;
      } finally {
        clearTimeout(timer); signal?.removeEventListener('abort',externalCancel);
        if (jobId) await this.cancelJob(jobId);
      }
    }
  }
  return {Client,parseChallenges,selectModels,ANONYMOUS_KEY,API_BASE};
});
