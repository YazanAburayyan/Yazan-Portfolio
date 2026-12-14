import {spawn} from 'node:child_process';
import {mkdir,readFile,writeFile,unlink} from 'node:fs/promises';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

const baseURL=(process.argv[2]||'http://127.0.0.1:4173').replace(/\/$/,'');
const reportName=baseURL.includes('127.0.0.1')?'local':'production';
const downloadPath=resolve(`.qa/downloads-${reportName}`);
await mkdir(downloadPath,{recursive:true});
const chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',[
 '--headless=new','--no-sandbox','--no-first-run','--remote-debugging-port=9223',
 `--user-data-dir=${resolve('.qa/release-browser')}`,'about:blank'
],{windowsHide:true,stdio:'ignore'});
const keepAlive=setInterval(()=>{},1000);
let ws;
const timers=new Set();
try {
 let target;
 for(let attempt=0;attempt<60;attempt++) {
  try {target=await(await fetch('http://127.0.0.1:9223/json/new?about:blank',{method:'PUT'})).json();break;}
  catch {await new Promise(r=>setTimeout(r,200));}
 }
 assert(target,'Browser started');
 ws=new WebSocket(target.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
 const pending=new Map();let sequence=0;
 const exceptions=[];const consoleErrors=[];const failedResponses=[];
 ws.onmessage=event=>{
  const message=JSON.parse(event.data);
  if(message.id&&pending.has(message.id)) {
   const callback=pending.get(message.id);pending.delete(message.id);
   clearTimeout(callback.timer);timers.delete(callback.timer);
   message.error?callback.reject(message.error):callback.resolve(message.result);
  }
  if(message.method==='Runtime.exceptionThrown')exceptions.push(message.params.exceptionDetails.text);
  if(message.method==='Runtime.consoleAPICalled'&&message.params.type==='error')consoleErrors.push(message.params.args.map(a=>a.value||a.description).join(' '));
  if(message.method==='Network.responseReceived') {
   const response=message.params.response;
   if(response.url.startsWith(baseURL)&&response.status>=400)failedResponses.push({url:response.url,status:response.status});
  }
 };
 const send=(method,params={})=>new Promise((resolve,reject)=>{
  const id=++sequence;
  const timer=setTimeout(()=>{pending.delete(id);reject(Error(`Browser timeout: ${method}`));},15000);
  timers.add(timer);pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params}));
 });
 const evaluate=async expression=>{
  const response=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(response.exceptionDetails)throw Error(JSON.stringify(response.exceptionDetails));
  return response.result.value;
 };
 const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 async function waitFor(expression,label) {
  for(let attempt=0;attempt<100;attempt++){if(await evaluate(expression))return;await pause(100);}
  throw Error('Timed out waiting for '+label);
 }
 await send('Runtime.enable');await send('Network.enable');await send('Page.enable');
 await send('Page.navigate',{url:baseURL+'/'});
 await waitFor("typeof applyTheme==='function'&&!!document.querySelector('[data-back-to-top]')",'page scripts');
 await pause(900);
 assert(await evaluate('!!window.vantaEffect&&!!window.THREE'),'Original animated background loaded');
 const reports=[];
 for(const width of [375,390,768,1024,1440,1920]) {
  await send('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:width<600});
  for(const theme of ['dark','light']) {
   await evaluate(`applyTheme('${theme}');scrollTo({top:0,behavior:'instant'})`);await pause(300);
   const state=await evaluate(`(()=>{const f=document.querySelector('footer');const fs=getComputedStyle(f);const g=getComputedStyle(document.querySelector('.hero-main'));return {theme:document.body.dataset.theme,overflow:document.documentElement.scrollWidth>innerWidth,glass:g.backdropFilter,nested:getComputedStyle(document.querySelector('.project')).backdropFilter,footerBackground:fs.backgroundColor,footerBlur:fs.backdropFilter,footerRadius:fs.borderRadius,footerDirection:getComputedStyle(document.querySelector('.footer-row')).flexDirection,year:document.querySelector('[data-footer-year]').textContent,expectedYear:String(new Date().getFullYear()),broken:[...document.images].filter(i=>i.currentSrc&&(!i.complete||!i.naturalWidth)).map(i=>i.src)}})()`);
   assert(!state.overflow,`Overflow: ${width}/${theme}`);assert.equal(state.theme,theme);
   assert(state.glass.includes(width<=820?'16px':'20px'));assert.equal(state.nested,'none');
   assert.equal(state.footerBackground,'rgba(0, 0, 0, 0)');assert.equal(state.footerBlur,'none');assert.equal(state.footerRadius,'0px');
   assert.equal(state.footerDirection,width<=600?'column':'row');assert.equal(state.year,state.expectedYear);assert.equal(state.broken.length,0);
   reports.push({width,...state});
   if(width===375||width===1440){const shot=await send('Page.captureScreenshot',{format:'png'});await writeFile(`.qa/release-${reportName}-${theme}-${width}.png`,Buffer.from(shot.data,'base64'));}
  }
 }
 // Theme button semantics and persistence.
 await evaluate("applyTheme('dark');document.querySelector('.theme-toggle').click()");
 assert(await evaluate("document.body.dataset.theme==='light'&&!!document.querySelector('.theme-icon .lucide-moon')"));
 await send('Page.reload');await waitFor("typeof applyTheme==='function'&&document.body.dataset.theme==='light'",'persisted theme');
 await evaluate("document.querySelector('.theme-toggle').click()");assert(await evaluate("!!document.querySelector('.theme-icon .lucide-sun')"));
 // Navigation click destinations, active indicators, and automatic scroll tracking.
 await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
 for(const id of ['about','skills','experience','projects','education']) {
  await evaluate(`document.querySelector('.topbar nav a[href="#${id}"]').click()`);
  await pause(1500);
  assert.equal(await evaluate("document.querySelector('.topbar nav a[aria-current=location]')?.hash"),'#'+id,`Active navigation ${id}`);
  assert.equal(await evaluate("document.querySelectorAll('.topbar nav a[aria-current=location]').length"),1);
 }
 await evaluate("history.replaceState(null,'',location.pathname);document.querySelector('#skills').scrollIntoView({block:'center',behavior:'instant'})");
 await waitFor("document.querySelector('.topbar nav a[aria-current=location]')?.hash==='#skills'",'automatic active indication');
 // All certificate links: image source, title, proportions, no new tabs, focus, all dismissal methods.
 const tabCount=(await(await fetch('http://127.0.0.1:9223/json/list')).json()).length;
 for(const width of [375,1440]) {
  await send('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:width<600});
  for(let index=0;index<5;index++) {
   const expected=await evaluate(`(()=>{const a=document.querySelectorAll('[data-certificate]')[${index}];return {href:a.href,title:a.querySelector('strong').textContent,target:a.target}})()`);
   assert.equal(expected.target,'');await evaluate(`document.querySelectorAll('[data-certificate]')[${index}].click()`);
   await waitFor("document.querySelector('dialog img').complete&&document.querySelector('dialog img').naturalWidth>0",'certificate image');await pause(200);
   const modal=await evaluate(`(()=>{const d=document.querySelector('dialog');const i=d.querySelector('img');const r=i.getBoundingClientRect();return {open:d.open,title:d.querySelector('h2').textContent,src:i.src,ratio:r.width/r.height,sourceRatio:i.naturalWidth/i.naturalHeight,visible:r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight,locked:document.body.style.overflow==='hidden',focus:d.contains(document.activeElement)}})()`);
   assert(modal.open&&modal.visible&&modal.locked&&modal.focus);assert.equal(modal.title,expected.title);assert.equal(modal.src,expected.href);assert(Math.abs(modal.ratio-modal.sourceRatio)<.01);
   if(index%3===0)await evaluate("document.querySelector('.certificate-modal__close').click()");
   else if(index%3===1){await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});}
   else {await send('Input.dispatchMouseEvent',{type:'mousePressed',x:1,y:1,button:'left',clickCount:1});await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:1,y:1,button:'left',clickCount:1});}
   await pause(250);assert.equal(await evaluate("document.querySelector('dialog').open"),false);
   assert.equal(await evaluate(`document.activeElement===document.querySelectorAll('[data-certificate]')[${index}]`),true);
   assert.equal(await evaluate('document.body.style.overflow'),'');
  }
 }
 assert.equal((await(await fetch('http://127.0.0.1:9223/json/list')).json()).length,tabCount);
 // Real browser download: header, checksum, and downloaded bytes.
 const filename='Yazan_Aburayyan_CV.pdf';
 const pdfURL=await evaluate("document.querySelector('.nav-cv').href");
 const pdf=await fetch(pdfURL);assert.equal(pdf.status,200);assert(pdf.headers.get('content-type').includes('application/pdf'));
 const approved=await readFile('assets/'+filename);const served=Buffer.from(await pdf.arrayBuffer());assert(served.equals(approved));
 let actual;
 for(const width of [375,1440]) {
  await send('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:width<600});
  const downloaded=resolve(downloadPath,filename);try{await unlink(downloaded);}catch{}
  await send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath});
  const downloadName=await evaluate("document.querySelector('.nav-cv').getAttribute('download')");
  assert.equal(downloadName,filename,'Correct public CV filename');
  await evaluate("document.querySelector('.nav-cv').click()");
  actual=undefined;
  for(let attempt=0;attempt<100;attempt++){try{actual=await readFile(downloaded);break;}catch{await pause(100);}}
  assert(actual&&actual.equals(approved),'Browser-downloaded PDF matches supplied CV at width '+width);
 }
 // Certificate slider, footer, and first-party resources.
 await evaluate("document.querySelector('.cert-next').click()");assert.equal(await evaluate('currentCertificateIndex'),1);
 assert.deepEqual(await evaluate("[...document.querySelectorAll('.project > h3')].map(h=>h.textContent)"),['Barakat Alhoot Cars','Curafile','Teeth — Dental Appointment Application','GitHub Portfolio']);
 const publicLinks=await evaluate("[...document.querySelectorAll('.project a,.footer-links a')].map(a=>a.href)");
 for(const url of ['https://barakat-alhoot-cars.vercel.app/ar','https://curafile.com/','https://github.com/YazanAburayyan','https://www.linkedin.com/in/yazan-aburayyan','mailto:aburayyan_y@yahoo.com'])assert(publicLinks.includes(url));
 const assets=await evaluate("[...document.querySelectorAll('a[href],img[src]')].map(a=>a.href||a.src).filter(url=>url.startsWith(location.origin)&&!url.includes('#'))");
 for(const url of new Set(assets)){const response=await fetch(url);assert.equal(response.status,200,'First-party asset '+url);}
 await evaluate("scrollTo({top:document.body.scrollHeight,behavior:'instant'});document.querySelector('[data-back-to-top]').click()");
 await waitFor('scrollY<1','Back to Top');
 assert.equal(exceptions.length,0,JSON.stringify(exceptions));assert.equal(consoleErrors.length,0,JSON.stringify(consoleErrors));assert.equal(failedResponses.length,0,JSON.stringify(failedResponses));
 const report={baseURL,status:'PASS',reports,checks:['both themes','six responsive widths','glass and unfiltered nested cards','active navigation: click and scroll','five certificate links: desktop/mobile','all modal close methods and focus restoration','no new certificate tabs','desktop/mobile CV downloads, correct filename and checksum','certificate slider','footer links/year/Back to Top','first-party assets','no browser exceptions or console errors'],pdfSHA256:createHash('sha256').update(actual).digest('hex')};
 await writeFile(`.qa/release-${reportName}.json`,JSON.stringify(report,null,2));console.log(JSON.stringify({baseURL,status:'PASS',checks:report.checks}));
} finally {
 for(const timer of timers)clearTimeout(timer);
 clearInterval(keepAlive);
 if(ws&&ws.readyState===WebSocket.OPEN){ws.send(JSON.stringify({id:999999,method:'Browser.close'}));ws.close();}
 chrome.kill();
}
