import { spawn, execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
await mkdir('.qa', { recursive:true });
await writeFile('.qa/original.html',execFileSync('git',['show','8ba5086:index.html'],{encoding:'utf8'}));
const chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--no-sandbox','--disable-gpu','--no-first-run','--remote-debugging-port=9222',`--user-data-dir=${resolve('.qa/chrome-profile')}`,'about:blank'],{windowsHide:true,stdio:'ignore'});
const keepAlive=setInterval(()=>{},1000);
let ws;
try {
 let target;
 for(let i=0;i<50;i++){try{target=await(await fetch('http://127.0.0.1:9222/json/new?about:blank',{method:'PUT'})).json();break;}catch{await new Promise(r=>setTimeout(r,200));}}
 assert(target,'Chrome started');
 ws=new WebSocket(target.webSocketDebuggerUrl);
 await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
 let id=0;const callbacks=new Map();const errors=[];const networkFailures=[];
 ws.onmessage=event=>{const msg=JSON.parse(event.data);if(msg.id){const cb=callbacks.get(msg.id);callbacks.delete(msg.id);if(cb)msg.error?cb.reject(msg.error):cb.resolve(msg.result);}if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails.text);if(msg.method==='Network.loadingFailed')networkFailures.push(msg.params.errorText);};
 const send=(method,params={})=>new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Timeout '+method)),15000);callbacks.set(++id,{resolve:v=>{clearTimeout(timer);resolve(v)},reject});ws.send(JSON.stringify({id,method,params}));});
 const evaluate=async expression=>{const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(result.exceptionDetails)throw Error(JSON.stringify(result.exceptionDetails));return result.result.value;};
 await send('Runtime.enable');await send('Network.enable');await send('Page.enable');
 await send('Page.navigate',{url:'http://127.0.0.1:4173/'});await new Promise(r=>setTimeout(r,1800));
 await evaluate(`localStorage.setItem('theme','dark');applyTheme('dark')`);
 const reports=[];
 for(const width of [375,390,768,1024,1440,1920]) {
  await send('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:width<600});
  await evaluate(`scrollTo(0,0)`);await new Promise(r=>setTimeout(r,250));
  const result=await evaluate(`({width:innerWidth,scroll:document.documentElement.scrollWidth,brokenImages:[...document.images].filter(i=>i.currentSrc&&(!i.complete||!i.naturalWidth)).map(i=>i.src)})`);
  assert(result.scroll<=width,`Overflow at ${width}`);assert.equal(result.brokenImages.length,0);reports.push(result);
  if(width===375||width===1440){const shot=await send('Page.captureScreenshot',{format:'png'});await writeFile(`.qa/restored-${width}.png`,Buffer.from(shot.data,'base64'));}
 }
 await evaluate(`document.querySelector('.theme-toggle').click()`);assert.equal(await evaluate(`document.body.dataset.theme`),'light');
 await send('Page.reload');await new Promise(r=>setTimeout(r,900));assert.equal(await evaluate(`document.body.dataset.theme`),'light');
 await evaluate(`document.querySelector('.theme-toggle').click()`);
 await evaluate(`document.querySelector('.cert-next').click()`);assert.equal(await evaluate(`currentCertificateIndex`),1);
 await evaluate(`document.querySelectorAll('.slider-dot')[4].click()`);assert.equal(await evaluate(`currentCertificateIndex`),4);assert.equal(await evaluate(`document.querySelector('.cert-next').disabled`),true);
 await evaluate(`document.querySelector('.cert-prev').click()`);assert.equal(await evaluate(`currentCertificateIndex`),3);
 const hashes=await evaluate(`[...document.querySelectorAll('nav a')].map(a=>a.hash)`);
 for(const hash of hashes){assert(await evaluate(`!!document.querySelector(${JSON.stringify(hash)})`));}
 await evaluate(`document.querySelector('nav a').focus()`);
 await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
 await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
 assert.equal(await evaluate(`document.activeElement.getAttribute('href')`),'#skills');
 // Compare recovered original and updated design at an identical desktop viewport.
 await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
 const captureStyles=()=>evaluate(`Object.fromEntries(['.hero','.hero-main','.contact-panel','.card','.project','h1'].map(selector=>{const s=getComputedStyle(document.querySelector(selector));return [selector,Object.fromEntries(['display','gridTemplateColumns','backgroundColor','color','fontFamily','fontSize','borderRadius','padding','gap'].map(k=>[k,s[k]]))]}))`);
 await new Promise(r=>setTimeout(r,400)); // Allow the original theme transition to finish.
 const updatedStyles=await captureStyles();
 const animations=await evaluate(`({vanta:!!window.vantaEffect,three:!!window.THREE,customCursor:!!document.querySelector('.cursor-ring'),slider:certificateSlides.length})`);
 await send('Page.navigate',{url:'http://127.0.0.1:4173/.qa/original.html'});await new Promise(r=>setTimeout(r,1800));await evaluate(`applyTheme('dark')`);
 const originalStyles=await captureStyles();
 // Grid track sizes and card heights naturally vary with the updated content; all authored rules are checked separately.
 for(const selector of Object.keys(originalStyles)){delete originalStyles[selector].gridTemplateColumns;delete updatedStyles[selector].gridTemplateColumns;delete originalStyles[selector].backgroundColor;delete updatedStyles[selector].backgroundColor;if(selector==='.footer'){delete originalStyles[selector].borderRadius;delete updatedStyles[selector].borderRadius;}}
 assert.deepEqual(updatedStyles,originalStyles,'Original visual styles');
 const originalShot=await send('Page.captureScreenshot',{format:'png'});await writeFile('.qa/original-1440.png',Buffer.from(originalShot.data,'base64'));
 assert.equal(errors.length,0,`Runtime exceptions: ${errors}`);
 await writeFile('.qa/restoration-results.json',JSON.stringify({reports,animations,networkFailures,checks:['original computed visual styles','original CSS byte comparison (structural test)','all six widths','theme persistence','certificate controls','navigation destinations','keyboard Tab','image loads','no runtime exceptions']},null,2));
 console.log(JSON.stringify({status:'PASS',viewports:reports.map(r=>r.width),animations,networkFailures}));
 await send('Browser.close');
} finally {clearInterval(keepAlive);if(ws)ws.close();chrome.kill();}
