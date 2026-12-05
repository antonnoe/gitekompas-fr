// Gerichte herkeuring GK-001 t/m GK-007: echte Chromium-browser, echte invoer, echte PDF.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";

const html = await readFile(new URL("../index.html", import.meta.url));
const config = await readFile(new URL("../peil-config.js", import.meta.url));
const server = createServer((req,res)=>{
  const path = new URL(req.url,"http://localhost").pathname;
  if(path==="/" || path==="/index.html"){res.writeHead(200,{"Content-Type":"text/html; charset=utf-8"});res.end(html);}
  else if(path==="/peil-config.js"){res.writeHead(200,{"Content-Type":"text/javascript; charset=utf-8"});res.end(config);}
  else{res.writeHead(404);res.end();}
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const origin = "http://127.0.0.1:"+server.address().port;
const dir = await mkdtemp(join(tmpdir(),"gitekompas-audit-"));
let browser;
let count = 0;
const check = (v, message)=>{assert.ok(v,message);count++;console.log("ok "+message);};
try{
  browser = await chromium.launch({headless:true});
  const page = await browser.newPage({viewport:{width:390,height:844},locale:"nl-NL"});
  const errors = [];
  page.on("pageerror",error=>errors.push(String(error)));
  await page.route("**/*",route=>route.request().url().startsWith(origin+"/")?route.continue():route.abort());
  await page.goto(origin+"/",{waitUntil:"domcontentloaded"});
  const tab = n=>page.locator('button[data-tab="t'+n+'"]').click();
  const select = (id,value)=>page.locator("#"+id).selectOption(value);
  const fill = (id,value)=>page.locator("#"+id).fill(String(value));
  const txt = async id=>(await page.locator("#"+id).innerText()).replace(/\s+/g," ").trim();

  // GK-003: actual printed document, not a DOM mock.
  await tab(7);
  check(!(await txt("reportKPIs")).includes("€") && (await txt("reportKPIs")).includes("Nog open"),"GK-003 geen fictieve kerncijfers");
  check((await txt("reportStatus")).includes("VOORLOPIG"),"GK-003 voorlopig boven rapport");
  const version=await txt("ver");
  const pdfPath=join(dir,"rapport.pdf");
  await page.pdf({path:pdfPath,format:"A4",printBackground:true});
  const pdfText=execFileSync("pdftotext",["-layout",pdfPath,"-"],{encoding:"utf8"}).replace(/\s+/g," ");
  check(pdfText.includes("VOORLOPIG")&&pdfText.includes("Nog open")&&!pdfText.includes("20.000"),"GK-003 lege PDF geen voorbeeldomzet");
  check((pdfText.split(version).length-1)===1&&!/\bVersie\s+V1\b/.test(pdfText),"GK-003 één versie in PDF");

  // GK-004: explicit unknown remains a valid profile.
  await tab(1);
  await select("residentie","non");
  await select("sociaal","unknown");
  await select("activiteit","meuble_classe");
  await fill("start","2026-07");
  check((await txt("qualityLabel"))==="30/100","GK-004 onbekend sociaal stelsel: 30 punten");
  await tab(2);
  await fill("eigenGebruik",0);
  await select("projectConfirmed","yes");
  await tab(3);
  await select("costsConfirmed","yes");

  // GK-001 and GK-002: genuine price and scenario entry.
  await tab(5);
  await fill("avgPrice",100);
  await fill("occLow",20);
  await fill("occMid",30);
  await fill("occHigh",40);
  await fill("shareAirbnb",100);
  await fill("shareBooking",0);
  await fill("shareDirect",0);
  await fill("feeAirbnb",15);
  await select("marketingVatBasis","incl");
  await select("marketingConfirmed","yes");
  check((await txt("mktResult")).includes("Nog open"),"GK-002 TTC-prijzen niet als omzet verwerkt");
  await select("marketingVatBasis","excl");
  await select("marketingConfirmed","yes");
  check((await txt("mktResult")).includes("184")&&(await txt("mktResult")).includes("5.500"),"GK-001 184 dagen en 5.500 euro");
  await tab(4);
  await select("omzetBron","mid");
  await select("regime","micro");
  check((await txt("periodInfo")).includes("184 exploitatiedagen"),"GK-001 afgeleide startperiode");
  check((await txt("taxResult")).includes("5.500")&&(await txt("taxResult")).includes("geen omrekening naar een jaaromzet"),"GK-001 voorspelling niet opnieuw geannualiseerd");
  check((await txt("socialResult")).includes("niet vastgesteld"),"GK-004 onbekend sociaal stelsel geen heffing");
  check((await txt("taxVatNotice")).includes("Btw niet gemodelleerd")&&(await txt("taxVatNotice")).includes("85.000")&&(await txt("taxVatNotice")).includes("37.500"),"GK-002 duidelijke btw-drempels");
  check((await txt("taxResult")).includes("barème inkomsten 2026 nog niet vastgesteld"),"GK-005 voorlopig IR-jaarlabel Tab 4");
  check((await txt("taxResult")).includes("Frankrijk–Nederland")&&(await txt("taxResult")).includes("Frankrijk–België"),"GK-006 verdragswaarschuwing Tab 4");
  await tab(7);
  check((await txt("reportKPIs")).includes("5.500"),"GK-001 hetzelfde bedrag in rapport");
  check((await txt("reportTax")).includes("Btw niet gemodelleerd")&&(await txt("reportTax")).includes("Frankrijk–België")&&(await txt("reportTax")).includes("barème inkomsten 2026 nog niet vastgesteld"),"GK-002/005/006 waarschuwingen in rapport");

  // Actual vs forecast; manual gross-inclusive input cannot confirm.
  await tab(4);
  await select("omzetBron","manual");
  await fill("omzet",5500);
  await select("vatBasis","incl");
  await select("omzetBron","manual");
  check((await txt("taxResult")).includes("Nog open"),"GK-002 handmatige TTC-omzet geblokkeerd");
  await select("vatBasis","excl");
  await select("manualKind","actual");
  await select("omzetBron","manual");
  check((await txt("taxResult")).includes("Werkelijke deelomzet omgerekend")&&(await txt("taxResult")).includes("10.910"),"GK-001 werkelijke deelomzet alleen als toekomstige referentie");
  await fill("worldIncome",40000);
  check((await txt("taxResult")).includes("€ 550"),"GK-005 standaardminimum zonder expliciete taux moyen-keuze");
  await select("tauxMoyen","yes");
  check((await txt("taxResult")).includes("gemiddeld tarief")&&(await txt("taxResult")).includes("€ 351"),"GK-005 expliciete keuze taux moyen");

  // GK-007: invalid enum and numeric values are rejected, free text is escaped.
  const attack='<img src=x onerror="window.__gkXss=1">';
  await page.evaluate(a=>{
    const s=JSON.parse(localStorage.getItem("gitekompas_v1"));
    s.context.activiteit=a;s.context.sociaal=a;s.context.start=a;
    s.project.jaarrond=a;s.project.pax=a;
    localStorage.setItem("gitekompas_v1",JSON.stringify(s));
  },attack);
  await page.reload({waitUntil:"domcontentloaded"});
  check(await page.locator("#activiteit").inputValue()===""&&await page.locator("#sociaal").inputValue()===""&&await page.locator("#start").inputValue()==="","GK-007 ongeldige context-enums geweigerd");
  check(await page.locator("#jaarrond").inputValue()==="mixed"&&await page.locator("#pax").inputValue()==="4","GK-007 ongeldige projectvelden geweigerd");
  await page.evaluate(a=>{
    const s=JSON.parse(localStorage.getItem("gitekompas_v1"));
    Object.assign(s.context,{residentie:"fr",sociaal:"fr",activiteit:"meuble_classe",start:"2024-08",adres:"test",confirmedAddress:"test",commune:a,insee:"12345",dep:"12"});
    Object.assign(s.project,{confirmed:"yes",strategieNote:a});
    localStorage.setItem("gitekompas_v1",JSON.stringify(s));
  },attack);
  await page.reload({waitUntil:"domcontentloaded"});
  await tab(2);
  check((await txt("strategieCard")).includes("<img") && await page.locator('#strategieCard img, #contextCard img').count()===0,"GK-007 vrije tekst blijft tekst, geen HTML");
  check(await page.evaluate(()=>window.__gkXss===undefined),"GK-007 geen uitgevoerde injectie");
  check(errors.length===0,"geen JavaScript-fouten: "+errors.join("; "));
  console.log("Gerichte browser- en PDF-herkeuring: "+count+" controles geslaagd.");
}finally{
  if(browser) await browser.close();
  await new Promise(resolve=>server.close(resolve));
  await rm(dir,{recursive:true,force:true});
}
