const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const assert=require('node:assert/strict');
const fixture=require('./fixtures/ai-horde-card.json');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:['--no-proxy-server']});
 try {
  const page=await browser.newPage({viewport:{width:1100,height:1000}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  let mode='retry',posts=0,deletes=0,statuses=0;
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Content-Type':'application/json'};
  await page.route('https://stablehorde.net/api/v2/**',async route=>{
   const req=route.request(),url=req.url();let data;
   if(req.method()==='OPTIONS'){await route.fulfill({status:204,headers});return;}
   if(req.method()==='DELETE'){deletes++;data={};}
   else if(url.includes('/workers?')){
    if(mode==='error'){await route.fulfill({status:503,headers,body:JSON.stringify({message:'Temporary outage'})});return;}
    data=[{online:true,maintenance_mode:false,max_length:512,max_context_length:2048,models:[fixture.model],performance:'100 tokens per second'}];
   }else if(req.method()==='POST'){posts++;data={id:'fixture-'+posts};}
   else {statuses++;data=mode==='pending'?{done:false,queue_position:2,wait_time:10}:{done:true,generations:[{text:mode==='retry'&&posts===1?'invalid JSON':JSON.stringify(Object.fromEntries(fixture.challenges.map((v,i)=>[i+1,v]))),model:fixture.model}]};}
   await route.fulfill({status:200,headers,body:JSON.stringify(data)});
  });
  await page.goto(pathToFileURL(path.resolve(__dirname,'../index.html')).href);
  await page.locator('#generate').click();await page.waitForFunction(()=>document.querySelectorAll('.bingo-cell').length===25);
  assert.equal(posts,2);assert.equal((await page.locator('.bingo-cell').allTextContents())[12],"Reader's Choice");
  console.log('PASS: direct-file launch, invalid-output retry, validated 25-cell card');
  mode='pending';await page.locator('#generate').click();
  await page.waitForFunction(()=>document.getElementById('generation-status').textContent.startsWith('Waiting'));
  await page.locator('#cancel').click();assert.equal(await page.locator('#generate').isEnabled(),true);
  assert.equal(await page.locator('.bingo-cell').count(),25);
  mode='valid';await page.locator('#generate').click();await page.waitForFunction(()=>document.getElementById('generation-status').textContent.includes('Your card is ready'));
  await page.waitForTimeout(100);assert.ok(deletes>=1);
  console.log('PASS: cancellation, remote deletion attempt, previous card preserved, immediate restart');
  mode='error';await page.locator('#generate').click();
  await page.waitForFunction(()=>document.getElementById('generation-status').textContent.includes('503'));
  assert.equal(await page.locator('#generate').isEnabled(),true);assert.equal(await page.locator('.bingo-cell').count(),25);
  mode='valid';await page.locator('#generate').click();await page.waitForFunction(()=>document.getElementById('generation-status').textContent.includes('Your card is ready'));
  await page.screenshot({path:'/tmp/bookbingo-browser-desktop.png',fullPage:true});
  await page.setViewportSize({width:390,height:844});await page.screenshot({path:'/tmp/bookbingo-mobile.png',fullPage:true});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.emulateMedia({media:'print'});assert.equal(await page.locator('.controls').isVisible(),false);assert.equal(await page.locator('#bingo-grid').isVisible(),true);
  assert.deepEqual(errors,[]);
  console.log('PASS: service error recovery, 390px layout, print layout, no page errors');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
