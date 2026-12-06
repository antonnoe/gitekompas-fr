// Regressietests V20: (1A) indicatief rekenen bij een start in een later jaar dan het parameterjaar; (2A) onderaan elke stap Vorige stap en Naar het stappenoverzicht.
// Draaien: node tests/v20.test.mjs (deel 1A zonder afhankelijkheden; deel 2A gebruikt Playwright, zie CLAUDE.md). Verwachtingen zijn met de hand bepaald.
import fs from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const html=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
const config=fs.readFileSync(new URL("../peil-config.js",import.meta.url),"utf8");
const script=html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]));
const init='  load();\n  setTab("t1");\n  renderAll();';
if(!script.includes(init))throw Error("test hook missing");
const expose=script.replace(init,init+'\n  window.test={state,renderAll,taxCompute,socialCompute,fiscalGate,exploitatiePeriode,besluitRegels,besluitOpen,dossierModel,dossierHtml,dossierTekst,dossierPunten,regimeVergelijking,stapCtx};');
const RealDate=Date;
const zetJaar=y=>{globalThis.Date=class extends RealDate{constructor(...a){a.length?super(...a):super(RealDate.UTC(y,5,1))}static now(){return RealDate.UTC(y,5,1)}}};
function boot(cfg){
  const win={};new Function("window",cfg||config)(win);
  const elements=new Map();
  const make=()=>({value:"",innerHTML:"",textContent:"",hidden:false,style:{},classList:{add(){},remove(){}},addEventListener(){},setAttribute(){},appendChild(){}});
  const doc={getElementById:id=>{if(!ids.has(id))throw Error("DOM id missing "+id);if(!elements.has(id))elements.set(id,make());return elements.get(id)},querySelectorAll:()=>[],createElement:()=>make()};
  const store={};
  const ls={getItem:k=>Object.hasOwn(store,k)?store[k]:null,setItem(k,v){store[k]=v},removeItem(k){delete store[k]}};
  new Function("window","document","localStorage",expose)(win,doc,ls);
  return {t:win.test,el:id=>elements.get(id)};
}
let n=0;const ok=(v,m)=>{n++;if(!v)throw Error("FOUT: "+m)};
const has=(s,x,m)=>ok(String(s).includes(x),m+" (mist: "+x+")");
const hasNot=(s,x,m)=>ok(!String(s).includes(x),m+" (staat er toch in: "+x+")");
const strip=s=>String(s).replace(/<[^>]*>/g,"").replace(/&amp;/g,"&").replace(/&#39;|&#x27;|&#039;/g,"'");
const codes=t=>t.fiscalGate().reasons.map(r=>r.code);
const LABEL="Indicatief: berekend met de laatst vastgestelde waarden (micro en sociale lasten 2026, barème inkomstenbelasting inkomsten 2025); de waarden voor 2027 zijn nog niet vastgesteld.";

// Scenario: twee vakantiewoningen in de Dordogne, start mei 2027, woonachtig in Nederland (niet-resident), gemeubileerd en geclassificeerd, klok 2026.
const scenario=(t,o={})=>{
  Object.assign(t.state.context,{residentie:"non",sociaal:"eea",activiteit:"meuble_classe",start:"2027-05",adres:"Le Bourg, Sarlat",confirmedAddress:"Le Bourg, Sarlat",commune:"Sarlat-la-Canéda",insee:"24520"});
  Object.assign(t.state.project,{confirmed:"yes",eigenGebruik:0,unitCount:2});
  Object.assign(t.state.financials,{confirmed:"yes",opexEnergie:2000});
  Object.assign(t.state.marketing,{confirmed:"yes",avgPrice:120,occMid:40,occLow:20,occHigh:60,shareAirbnb:100,shareBooking:0,shareDirect:0,feeAirbnb:10,blockDays:0});
  Object.assign(t.state.tax,{omzetBron:"mid",regime:"micro",omzetVorig:null,householdScope:"yes",socialMode:"patrimoine",startjaar:"start",btwBasis:"excl",worldIncome:30000},o);
};
const telOpenBeslissingen=h=>{const m=/Open beslissingen \((\d+)\)/.exec(strip(h));return m?Number(m[1]):null;};

try{
zetJaar(2026);

// 1. Het scenario: bedragen met label, status Aanname, open punt op drie plekken gelijk geteld.
{
  const {t,el}=boot();scenario(t);t.renderAll();
  const p=t.exploitatiePeriode();
  ok(p.jaar===2027&&p.dagen===245,"exploitatiejaar 2027 met 245 dagen (mei t/m december)");
  const g=t.fiscalGate();
  ok(g.ok&&g.reasons.length===0,"poort open: het prognosejaar blokkeert niet meer, "+JSON.stringify(g.reasons));
  ok(g.indicatief&&g.indicatief.pj===2026&&g.indicatief.ej===2027&&g.indicatief.tekst===LABEL,"label met jaren uit de bestaande functies");
  const tax=t.taxCompute();
  ok(tax.chosenBase>0&&tax.minTax&&tax.minTax.amount>0,"belastbare basis en minimumheffing zijn berekend");
  const eur=v=>"€ "+Math.round(v).toLocaleString("nl-NL");
  const st6=strip(el("taxResult").innerHTML);
  has(st6,LABEL,"stap 6: label");
  has(st6,"Belastbare basis (gekozen)","stap 6: rij belastbare basis");
  hasNot(st6,"Niet vastgesteld:","stap 6: geen blokkademelding");
  has(st6,"Niet-resident, minimumheffing (art. 197 A CGI):","stap 6: minimumheffing");
  ok((st6.split(LABEL).length-1)===1,"stap 6: het label staat één keer (v21: niet meer bij advies, tabel en minimumheffing), "+(st6.split(LABEL).length-1)+"x");
  has(strip(el("regimeVergelijking")?el("regimeVergelijking").innerHTML:el("taxResult").innerHTML),"Aanname","vergelijking: status Aanname (het label zelf staat één keer bovenaan)");
  has(el("dashNote").textContent,LABEL,"dashboard: label");
  const regels=t.besluitRegels(), rij=regels.find(r=>r.id==="indicatief");
  ok(rij&&rij.status==="aanname"&&rij.open&&rij.uitkomst.includes("2026")&&rij.uitkomst.includes("2027")&&rij.stap===6,"besluitregel indicatief: status Aanname, open, stap 6 (v21: korte uitkomst, het label staat apart)");
  const f=regels.find(r=>r.id==="f");
  ok(f.status==="aanname"&&!f.uitkomst.includes("Indicatief: berekend met"),"regime (gekozen micro): status Aanname, zonder herhaald label (v21)");
  // Open punten: dezelfde telling in Open beslissingen (dashboard), het dossier en de gedeelde bron.
  const open=t.besluitOpen(regels);
  ok(open.some(r=>r.id==="indicatief"),"open beslissingen bevatten de indicatieve berekening");
  const dash=telOpenBeslissingen(el("dashOpen").innerHTML);
  ok(dash===open.length,"dashboard Open beslissingen ("+dash+") = bron ("+open.length+")");
  const m=t.dossierModel(), dh=t.dossierHtml(m), dt=t.dossierTekst(m);
  const dosN=/Er (?:is|zijn) nog (\d+) open beslissing/.exec(strip(dh));
  ok(dosN&&Number(dosN[1])===open.length,"dossier: aantal open beslissingen ("+(dosN&&dosN[1])+") = bron ("+open.length+")");
  const puntenN=/nog niet volledig, (\d+) open punt/.exec(strip(el("dashOpen").innerHTML));
  ok(!puntenN||Number(puntenN[1])===t.dossierPunten().length,"dossierbanner en punten gelijk");
  ok(t.dossierPunten().some(x=>x.stap===6&&x.tekst.includes("Indicatieve berekening")&&x.tekst.includes("2027")),"dossierpunten bevatten de indicatieve berekening als open punt met de reden");
  // Dossier in HTML en tekst: label bij de bedragen, status Aanname bij advies en gekozen regime.
  const dss=strip(dh);
  has(dss,LABEL,"dossier HTML: label");
  ok((dh.split(LABEL).length-1)===1,"dossier HTML: het label staat één keer (v21), "+(dh.split(LABEL).length-1)+"x");
  has(dt,LABEL,"dossier tekst: label");
  ok((dt.split(LABEL).length-1)===1,"dossier tekst: het label staat één keer (v21), "+(dt.split(LABEL).length-1)+"x");
  const regelRegime=dt.split("\n").find(x=>x.startsWith("- **Gekozen regime:**"));
  ok(regelRegime&&regelRegime.includes("[Aanname]")&&!regelRegime.includes("Indicatief: berekend met"),"dossier tekst: gekozen regime met [Aanname], zonder herhaald label (v21): "+regelRegime);
  const regelAdvies=dt.split("\n").find(x=>x.startsWith("- **Vergelijking belastbare grondslag"));
  ok(regelAdvies&&regelAdvies.includes("[Aanname]"),"dossier tekst: regimeadvies [Aanname]");
  const kpi=dt.split("\n").filter(x=>x.includes("Belastbare basis (gekozen)")).join(" ");
  has(kpi,eur(tax.chosenBase).replace("€ ","€ "),"dossier tekst: bedrag belastbare basis");
  has(dt,"Indicatieve berekening: waarden van 2026 voor prognosejaar 2027","dossier tekst: open punt met naam");
  // Dezelfde situatie met een start in het parameterjaar: geen label, een open punt minder.
  const b=boot();scenario(b.t,{startjaar:"start"});b.t.state.context.start="2026-09";b.t.renderAll();
  ok(!b.t.fiscalGate().indicatief&&b.t.fiscalGate().ok,"start 2026: geen indicatief label");
  hasNot(b.t.dossierTekst(),"Indicatief: berekend met","start 2026: geen label in het dossier");
  ok(!b.t.besluitRegels().some(r=>r.id==="indicatief"),"start 2026: geen open punt indicatief");
  ok(b.t.besluitOpen(b.t.besluitRegels()).length===open.length-1,"start 2026: precies één open punt minder");
}

// 2. Elke andere reden blijft blokkeren (en geeft dan geen label en geen bedragen).
{
  const gevallen=[
    ["residentie niet vastgesteld",t=>{t.state.context.residentie="unknown";},"residentie"],
    ["tegenstrijdig startjaar",t=>{t.state.tax.startjaar="nee";},"startjaar"],
    ["btw incl.",t=>{t.state.tax.btwBasis="incl";},"btw"],
    ["locatie niet bevestigd",t=>{t.state.context.confirmedAddress="";},"locatie"],
    ["project niet bevestigd",t=>{t.state.project.confirmed="no";},"tab2"],
    ["kosten niet bevestigd",t=>{t.state.financials.confirmed="no";},"tab3"],
    ["omzetbron niet bevestigd",t=>{t.state.tax.omzetBron="";},"omzet"]
  ];
  for(const [naam,wijzig,code] of gevallen){
    const {t,el}=boot();scenario(t);wijzig(t);t.renderAll();
    const g=t.fiscalGate();
    ok(!g.ok&&codes(t).length>0,naam+": poort dicht ("+codes(t).join("+")+")");
    ok(codes(t).includes(code)||naam==="residentie niet vastgesteld","reden "+code+" aanwezig bij "+naam+": "+codes(t).join("+"));
    ok(!codes(t).includes("jaar"),naam+": de reden jaar is er niet bij");
    const st6=strip(el("taxResult").innerHTML);
    has(st6,"Niet vastgesteld",naam+": stap 6 zegt Niet vastgesteld");
    hasNot(st6,"Indicatief: berekend met",naam+": geen label zolang de poort dicht is");
    const dt=t.dossierTekst();
    hasNot(dt,"Indicatief: berekend met",naam+": geen label in het dossier");
    has(dt,"Niet vastgesteld",naam+": dossier Niet vastgesteld");
  }
  // Een prognosejaar vóór het parameterjaar blijft ook blokkeren (alleen "na" wordt indicatief).
  const {t}=boot();scenario(t,{startjaar:"na"});t.state.context.start="2024-03";t.renderAll();
  ok(codes(t).includes("jaar")&&!t.fiscalGate().ok&&!t.fiscalGate().indicatief,"prognosejaar vóór het parameterjaar: reden jaar blijft");
}

// 3. Staan er waarden voor het prognosejaar in peil-config.js, dan rekent de tool vanzelf niet-indicatief (geïnjecteerde parameterset 2027; geen waarden toegevoegd aan het echte bestand).
{
  ok(config.includes('const MICRO_JAAR = "inkomsten 2026";'),"peil-config.js heeft het parameterjaar 2026");
  const cfg2027=config.replace('const MICRO_JAAR = "inkomsten 2026";','const MICRO_JAAR = "inkomsten 2027";');
  ok(cfg2027!==config,"geïnjecteerde configuratie met parameterjaar 2027");
  const {t,el}=boot(cfg2027);scenario(t);t.renderAll();
  ok(t.fiscalGate().ok&&!t.fiscalGate().indicatief,"parameterjaar 2027: poort open en niet indicatief");
  hasNot(strip(el("taxResult").innerHTML),"Indicatief: berekend met","parameterjaar 2027: geen label in stap 6");
  hasNot(t.dossierTekst(),"Indicatief: berekend met","parameterjaar 2027: geen label in het dossier");
  hasNot(el("dashNote").textContent,"Indicatief: berekend met","parameterjaar 2027: geen label op het dashboard");
  ok(!t.besluitRegels().some(r=>r.id==="indicatief")&&t.besluitRegels().find(r=>r.id==="f").status!=="aanname"||t.besluitRegels().find(r=>r.id==="f").status==="aanname"&&!t.besluitRegels().find(r=>r.id==="f").uitkomst.includes("Indicatief"),"parameterjaar 2027: geen indicatieve besluitregel, regime zonder label");
  // Met parameterjaar 2027 is een start in 2028 weer indicatief, met jaren uit dezelfde bron.
  const c=boot(cfg2027);scenario(c.t);c.t.state.context.start="2028-02";c.t.renderAll();
  has(c.t.fiscalGate().indicatief.tekst,"micro en sociale lasten 2027, barème inkomstenbelasting inkomsten 2026); de waarden voor 2028","jaartallen dynamisch");
}

// 4. De rekenmotor is niet veranderd: dezelfde bedragen in 2026 en 2027 voor identieke invoer (alleen de weergave en de poort verschillen).
{
  const a=boot();scenario(a.t,{startjaar:"start"});a.t.state.context.start="2026-05";a.t.renderAll();
  const b=boot();scenario(b.t);b.t.renderAll();
  const ta=a.t.taxCompute(), tb=b.t.taxCompute();
  // De exploitatiedagen verschillen (2026-05 en 2027-05 geven beide 245 dagen), dus de bedragen zijn gelijk.
  ok(ta.chosenBase===tb.chosenBase&&ta.omzet===tb.omzet&&ta.minTax.amount===tb.minTax.amount,"zelfde bedragen bij start mei 2026 en mei 2027");
}
}finally{globalThis.Date=RealDate;}
console.log("GîteKompas V20 deel 1A: "+n+" controles geslaagd.");

// 2A. Browser: onderaan elke stap Vorige stap en Naar het stappenoverzicht.
const require=createRequire(import.meta.url);
const {chromium}=require("playwright");
const staat=fileURLToPath(new URL("../index.html",import.meta.url));
const browser=await chromium.launch();
try{
  for(const w of [390,1280]){
    const ctx=await browser.newContext({viewport:{width:w,height:800},locale:"nl-NL"});
    const page=await ctx.newPage();page.setDefaultTimeout(8000);
    const errs=[];page.on("pageerror",e=>errs.push(String(e)));
    await page.route(/.*/,r=>r.request().url().startsWith("file:")?r.continue():r.abort());
    await page.goto("file://"+staat+"#stap-0");
    await page.locator("#stap-0").waitFor();
    for(let s=0;s<=7;s++){
      await page.evaluate(x=>{location.hash="#stap-"+x;},s);
      await page.waitForFunction(x=>!document.getElementById("stap-"+x).hidden,s);
      const sec=page.locator("#stap-"+s);
      const aantalOv=await sec.locator("[data-stap-overzicht]").count();
      const aantalVo=await sec.locator("[data-stap-vorige]").count();
      ok(aantalOv===1,`${w}: stap ${s}: precies één knop Naar het stappenoverzicht`);
      ok(aantalVo===(s===0?0:1),`${w}: stap ${s}: ${s===0?"geen":"één"} knop Vorige stap`);
      const tekst=await sec.locator("[data-stap-overzicht]").innerText();
      ok(tekst.trim()==="Naar het stappenoverzicht",`${w}: stap ${s}: tekst van de knop`);
      if(s>0){
        ok((await sec.locator("[data-stap-vorige]").innerText()).trim()==="Vorige stap",`${w}: stap ${s}: tekst Vorige stap`);
        ok(await sec.locator("[data-stap-vorige]").isVisible(),`${w}: stap ${s}: Vorige stap zichtbaar`);
      }
      ok(await sec.locator("[data-stap-overzicht]").isVisible(),`${w}: stap ${s}: Naar het stappenoverzicht zichtbaar`);
      for(const sel of ["[data-stap-overzicht]","[data-stap-vorige]"]){
        const l=sec.locator(sel);
        if(await l.count()){const h=await l.evaluate(e=>e.getBoundingClientRect().height);ok(h>=44,`${w}: stap ${s}: ${sel} minstens 44 px hoog (${h})`);}
      }
      if(s>=1&&s<=6) ok((await sec.locator("[data-stap-ja]").innerText()).trim()==="Ja, volgende stap"&&(await sec.locator("[data-stap-ja]").getAttribute("class")).includes("btn-primary"),`${w}: stap ${s}: Ja, volgende stap blijft de primaire knop`);
      ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),`${w}: stap ${s}: geen horizontale scroll`);
    }
    // Vorige stap: 1 naar 0, 7 naar 6, met focus op de kop, aria-current en titel; bevestigingen blijven.
    await page.evaluate(()=>{location.hash="#stap-1";});
    await page.waitForFunction(()=>!document.getElementById("stap-1").hidden);
    const voor=await page.evaluate(()=>localStorage.getItem("gitekompas_v1"));
    await page.locator('#stap-1 [data-stap-vorige="1"]').click();
    await page.waitForFunction(()=>!document.getElementById("stap-0").hidden&&document.getElementById("stap-1").hidden);
    ok(await page.evaluate(()=>document.activeElement&&document.activeElement.id==="stap-0-kop"),w+": Vorige stap in stap 1: focus op de kop van het voorblad");
    ok(await page.locator('#nav [data-stap="0"]').getAttribute("aria-current")==="step",w+": aria-current op het voorblad");
    ok(await page.evaluate(()=>location.hash)==="#stap-0",w+": hash #stap-0");
    ok(await page.evaluate(()=>localStorage.getItem("gitekompas_v1"))===voor,w+": Vorige stap verandert niets aan de invoer");
    await page.evaluate(()=>{location.hash="#stap-7";});
    await page.waitForFunction(()=>!document.getElementById("stap-7").hidden);
    await page.locator('#stap-7 [data-stap-vorige="7"]').click();
    await page.waitForFunction(()=>!document.getElementById("stap-6").hidden&&document.getElementById("stap-7").hidden);
    ok(await page.evaluate(()=>document.activeElement&&document.activeElement.id==="stap-6-kop"&&/^Stap 6 van 7/.test(document.title)),w+": Vorige stap in stap 7: stap 6 met focus en titel");
    // Naar het stappenoverzicht: focus op de knop van de huidige stap; mobiel opent het paneel.
    await page.locator('#stap-6 [data-stap-overzicht]').click();
    ok(await page.evaluate(()=>{const a=document.activeElement;return !!a&&a.getAttribute("data-stap")==="6"&&!!a.closest("#nav");}),w+": focus op de knop van de huidige stap in het overzicht");
    if(w<700){
      ok(await page.locator("#nav").isVisible()&&(await page.locator("#barBtn").getAttribute("aria-expanded"))==="true",w+": op mobiel opent het stappenpaneel");
      await page.keyboard.press("Escape");
      ok(!(await page.locator("#nav").isVisible()),w+": Escape sluit het paneel weer");
    }else ok(await page.locator("#nav").isVisible(),w+": breed: de zijbalk is zichtbaar");
    // Print: de knoppen zijn niet zichtbaar (stap 7).
    await page.evaluate(()=>{location.hash="#stap-7";});
    await page.waitForFunction(()=>!document.getElementById("stap-7").hidden);
    await page.emulateMedia({media:"print"});
    ok(await page.evaluate(()=>[...document.querySelectorAll("[data-stap-vorige],[data-stap-overzicht]")].every(e=>e.offsetParent===null&&getComputedStyle(e).display==="none"||e.getClientRects().length===0)),w+": in print geen Vorige stap en geen Naar het stappenoverzicht");
    await page.emulateMedia({media:"screen"});
    ok(errs.length===0,w+": geen scriptfouten: "+errs.join("; "));
    await ctx.close();
  }
}finally{await browser.close();}
console.log("GîteKompas V20: "+n+" controles geslaagd.");
