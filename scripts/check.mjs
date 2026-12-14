import { readFile, access } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const html = await readFile('index.html','utf8');
const original = execFileSync('git',['show','8ba5086:index.html'],{encoding:'utf8'});
const css = source => source.match(/<style>([\s\S]*?)<\/style>/)[1];
const approved = execFileSync('git',['show','7d760f1:index.html'],{encoding:'utf8'});
assert.equal(css(html),css(approved),'Approved complete CSS preserved exactly');
const originalCSS=css(original).trimEnd();
assert(css(html).startsWith(originalCSS),'Original CSS must be unchanged');
const navigation = html.match(/<nav[^>]*>[\s\S]*?<\/nav>/)[0];
assert.deepEqual([...navigation.matchAll(/href="(#[^"]+)"/g)].map(m=>m[1]), ['#about','#skills','#experience','#projects','#education'], 'Navigation destinations preserved');
assert.deepEqual([...html.matchAll(/<section\b[^>]*>/g)].map(m=>m[0]),[...original.matchAll(/<section\b[^>]*>/g)].map(m=>m[0]),'Original section structure');
assert(html.includes('<h1>Yazan<br>Aburayyan</h1>'),'Original hero name layout');
const behavior = source => source.match(/<script>([\s\S]*?)<\/script>/)[1].replace(/^.*themeIcon\.(?:textContent|innerHTML).*$/m,'THEME_LIBRARY_ICON');
assert.equal(behavior(html),behavior(original),'Original JavaScript preserved except library theme icon replacement');
for(const source of ['https://cdnjs.cloudflare.com/ajax/libs/three.js/r134/three.min.js','https://cdn.jsdelivr.net/npm/vanta@latest/dist/vanta.net.min.js']) assert(html.includes(source),'Original animation dependency');
for(const text of ['// Card tilt','// Custom mouse effect','function updateCertificateSlider','function animateRing']) assert(html.includes(text),'Original animation and slider behavior');
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
assert.equal(ids.length,new Set(ids).size,'No duplicate IDs');
for(const [,url] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
 if(url.startsWith('#')) assert(ids.includes(url.slice(1)),`Missing anchor ${url}`);
 else if(!/^(https?:|mailto:|tel:)/.test(url)) await access(decodeURIComponent(url.replaceAll('&amp;','&')));
}
for(const [,source] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) new vm.Script(source);
assert(html.indexOf('<h3>Barakat Alhoot Cars</h3>')<html.indexOf('<h3>Curafile</h3>'),'Featured order');
for(const project of ['GitHub Portfolio']) assert(html.includes(`<h3>${project}</h3>`),'Original projects preserved');
// Every inline SVG must exactly match a downloaded library asset; no paths are authored here.
const {readdir}=await import('node:fs/promises');
const library=await Promise.all((await readdir('assets/icons')).filter(p=>p.endsWith('.svg')).map(p=>readFile(`assets/icons/${p}`,'utf8')));
for(const svg of html.split('<script src=')[0].match(/<svg[\s\S]*?<\/svg>/g)||[]) assert(library.some(source=>source.includes(svg)), 'SVG must come unchanged from Lucide or Simple Icons');
assert(!/[\u{1F300}-\u{1FAFF}\u2600\uFE0F]/u.test(html),'No emoji icons');
console.log('PASS: original CSS, navigation, sections, hero layout, animations, slider, project preservation, library icon provenance, inline JavaScript syntax, local assets and anchors.');

for (const [,json] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) JSON.parse(json);
assert(html.includes('Software Developer | IT Engineer | Digital Solutions'),'New professional headline');
assert(html.includes('download="Yazan_Aburayyan_CV.pdf"'),'Requested CV download filename');
assert(!html.includes('Yazan_Aburayyan_Software_Developer_CV.pdf'),'No obsolete CV link');
for (const value of ['approximately 30%','approximately $1,400','approximately 14','approximately eight clients','four hospitals','Teeth — Dental Appointment Application','Supabase','Gemini API','React']) assert(html.includes(value),'CV-verified content: '+value);
console.log('PASS: approved design CSS, latest CV filename, structured data, and documented achievements.');

assert.equal([...html.matchAll(/<h3>Curafile<\/h3>/g)].length,1,'Curafile has one project heading');
const curafile=html.match(/<h3>Curafile<\/h3>([\s\S]*?)<\/article>/)[1];
assert(curafile.includes('approximately $1,400 annually'),'Curafile savings render correctly');
