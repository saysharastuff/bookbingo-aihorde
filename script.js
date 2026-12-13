'use strict';
// Customize the reading theme here. Keep the numbered JSON format intact.
const prompt = `Generate 24 unique reading challenges for a book bingo card.
Return ONLY a valid JSON object with exactly the keys "1" through "24".
Every value must be a different, concise challenge of three words or fewer.
Use family-friendly challenges suitable for middle-grade readers.
Example format (continue with your own challenges through key "24"):
{"1":"Award winner","2":"Space adventure","3":"Animal protagonist"}
Do not include explanations, Markdown, or book recommendations. Return the JSON object only.`;

let activeController=null;
const byId=id=>document.getElementById(id);
function setStatus(text) { byId('generation-status').textContent=text; }
function setBusy(busy) {
  byId('generate').disabled=busy;
  byId('cancel').hidden=!busy;
  byId('api-key').disabled=busy;
}
function generateBingoCard(challenges) {
  const shuffled=[...challenges];
  for(let i=shuffled.length-1;i>0;i--) { const j=Math.floor(Math.random()*(i+1)); [shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]]; }
  shuffled.splice(12,0,"Reader's Choice");
  byId('bingo-grid').replaceChildren();
  for(const [index,text] of shuffled.entries()) {
    const cell=document.createElement('div');cell.className='bingo-cell';cell.textContent=text;
    if(index===12)cell.classList.add('readers-choice');
    byId('bingo-grid').append(cell);
  }
  byId('footer').hidden=false;
}
async function startGeneration() {
  if(activeController)return;
  const controller=new AbortController(); activeController=controller; setBusy(true);
  const client=new BookBingoHorde.Client({apiKey:byId('api-key').value.trim() || BookBingoHorde.ANONYMOUS_KEY,onProgress:text=>{if(activeController===controller)setStatus(text);}});
  try {
    const result=await client.generate(prompt,{signal:controller.signal});
    if(controller.signal.aborted)return;
    generateBingoCard(result.challenges);
    byId('model-name').textContent=result.model;
    setStatus('Your card is ready. Review the challenges before sharing or printing.');
  } catch(error) {
    if(activeController!==controller)return;
    setStatus(controller.signal.aborted?'Generation cancelled. You can start a new card.':error.message || 'Could not connect to AI Horde. Please try again.');
  } finally { if(activeController===controller){activeController=null;setBusy(false);} }
}
byId('generate').addEventListener('click',startGeneration);
byId('cancel').addEventListener('click',()=>{activeController?.abort();activeController=null;setBusy(false);setStatus('Generation cancelled. You can start a new card.');});
byId('print').addEventListener('click',()=>window.print());
