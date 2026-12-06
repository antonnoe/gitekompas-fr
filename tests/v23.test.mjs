// Regressietests V23: Kort antwoord (stap 6, bovenaan het dossier en in de tekst), sociale aanname in het startjaar met [i]-uitleg, tekstcorrectie "de façon habituelle".
// Draaien: node tests/v23.test.mjs (deel 1 zonder afhankelijkheden; deel 2 gebruikt Playwright, met axe-core als AXE_PAD naar axe.min.js staat of axe-core te vinden is).
import fs from "node:fs";
import {createRequire} from "node:module";
import {fileURLToPath} from "node:url";
const html=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
const config=fs.readFileSync(new URL("../peil-config.js",import.meta.url),"utf8");
const script=html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]));
const init='  load();\n  setTab("t1");\n  renderAll();';
if(!script.includes(init))throw Error("test hook missing");
const expose=script.replace(init,init+'\n  window.test={state,renderAll,taxCompute,socialCompute,cashflowCompute,fiscalGate,dossierModel,dossierHtml,dossierTekst,dossierPunten,puntenZin,besluitOpen,besluitRegels,applyInput,antwoordModel,antwoordHtml,startjaarMicroWaarschuwing,regimeVergelijking};');
const RealDate=Date;
const zetJaar=y=>{globalThis.Date=class extends RealDate{constructor(...a){a.length?super(...a):super(RealDate.UTC(y,5,1))}static now(){return RealDate.UTC(y,5,1)}}};
function boot(){
  const win={};new Function("window",config)(win);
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
const tel=(s,x)=>String(s).split(x).length-1;
const eur=v=>"€ "+Math.round(v).toLocaleString("nl-NL");
const KOP="Indicatief: berekend met";

const scenario=(t,o={},cl={})=>{
  Object.assign(t.state.context,{residentie:"non",sociaal:"eea",soort:"meuble",classificatie:"geclassificeerd",activiteit:"meuble_classe",start:"2027-05",adres:"Le Bourg, Sarlat",confirmedAddress:"Le Bourg, Sarlat",commune:"Sarlat-la-Canéda",insee:"24520"},cl);
  Object.assign(t.state.project,{confirmed:"yes",eigenGebruik:0,unitCount:2});
  Object.assign(t.state.financials,{confirmed:"yes",opexEnergie:2000});
  Object.assign(t.state.marketing,{confirmed:"yes",avgPrice:120,occMid:40,occLow:20,occHigh:60,shareAirbnb:100,shareBooking:0,shareDirect:0,feeAirbnb:10,blockDays:0});
  Object.assign(t.state.tax,{omzetBron:"mid",regime:"micro",omzetVorig:null,householdScope:"yes",socialMode:"patrimoine",startjaar:"start",btwBasis:"excl",worldIncome:30000},o);
  t.state.stappen.bevestigd[1]="2026-06-01";t.state.stappen.bevestigd[2]="2026-06-01";t.state.stappen.bevestigd[6]="2026-06-01";
};
const LAAG={omzetBron:"manual",omzet:8000,kanaalKosten:0};
const staat=t=>JSON.stringify({schema:4,...t.state});

try{
zetJaar(2026);

// 1. Het antwoordblok in stap 6, het dossier en de tekst: aanwezig, uit één bron, cijfers gelijk aan stap 6.
{
  const {t,el}=boot();scenario(t);t.renderAll();
  const m=t.antwoordModel(), tax=t.taxCompute(), st6=strip(el("taxResult").innerHTML), dh=t.dossierHtml(), dt=t.dossierTekst();
  ok(tax.gate.ok&&tax.gate.indicatief,"scenario: poort open en indicatief");
  has(el("taxResult").innerHTML,'data-antwoord="1"',"stap 6: antwoordblok");
  has(dh,'id="antwoord-kaart-dos"',"dossier: antwoordblok");
  ok(dh.indexOf('id="antwoord-kaart-dos"')<dh.indexOf('id="reportMeta"'),"dossier: het antwoordblok staat bovenaan");
  ok(el("taxResult").innerHTML.indexOf('data-antwoord="1"')<el("taxResult").innerHTML.indexOf("<b>Activiteit:</b>"),"stap 6: het antwoordblok staat bovenaan");
  const labels=m.tegels.map(x=>x.l);
  ok(labels.join("|")==="Regime 2027|Belastbaar bedrag|Minimumheffing Frankrijk|Kasstroom vóór heffingen","tegels (niet-resident, start 2027): "+labels.join("|"));
  const w=Object.fromEntries(m.tegels.map(x=>[x.l,x.w]));
  ok(w["Regime 2027"]==="Micro-BIC","regime: "+w["Regime 2027"]);
  ok(w["Belastbaar bedrag"]===eur(tax.chosenBase),"belastbaar bedrag gelijk aan stap 6 (één bron)");
  ok(w["Minimumheffing Frankrijk"]===eur(tax.minTax.amount),"minimumheffing gelijk aan stap 6");
  ok(w["Kasstroom vóór heffingen"]===eur(t.cashflowCompute().cash),"kasstroom gelijk aan het dashboard (cashflowCompute)");
  has(st6,"Belastbare basis (gekozen)"+eur(tax.chosenBase),"stap 6: rij met hetzelfde bedrag");
  has(st6,"Niet-resident, minimumheffing (art. 197 A CGI): "+eur(tax.minTax.amount),"stap 6: minimumheffing met hetzelfde bedrag");
  for(const [l,v] of Object.entries(w)) { has(st6,l,"stap 6: tegel "+l); has(strip(dh),l+v,"dossier: tegel "+l+" met waarde"); has(dt,"- **"+l+":** "+v.replace(/€/g,"€"),"tekst: tegel "+l); }
  // Het label (de bestaande tekst) staat één keer per plek, in het antwoordblok.
  ok(tel(st6,KOP)===1,"stap 6: label één keer ("+tel(st6,KOP)+")");
  ok(tel(strip(dh),KOP)===1&&tel(dt,KOP)===1,"dossier en tekst: label één keer");
  ok(m.indicatief===t.fiscalGate().indicatief.tekst,"label is de bestaande tekst");
  // Tekst: het korte blok staat bovenaan, voor de rest van het dossier.
  ok(dt.indexOf("## Kort antwoord")>0&&dt.indexOf("## Kort antwoord")<dt.indexOf("Datum van opmaak"),"tekst: Kort antwoord bovenaan");
  has(dt,"**"+m.open.tekst+"**","tekst: aantal open punten");
  // Open punten: aantal uit dezelfde functie als het dossier, knop aanwezig.
  const np=t.dossierPunten().length;
  ok(m.open.n===np&&np>0,"open punten gelijk aan dossierPunten: "+m.open.n+" en "+np);
  ok(m.open.tekst==="Nog open: "+t.puntenZin(t.dossierPunten())+".","één telling: dezelfde zin als dashboard en dossierkop (puntenZin)");
  const nb=t.besluitOpen(t.besluitRegels()).length;
  has(m.open.tekst,nb+" open "+(nb===1?"beslissing":"beslissingen"),"het blok noemt hetzelfde aantal open beslissingen als Waar sta je ("+nb+")");
  has(strip(dh),"Er "+(nb===1?"is":"zijn")+" nog "+nb+" open "+(nb===1?"beslissing":"beslissingen"),"Waar sta je: hetzelfde aantal");
  has(dh,'data-antwoord-open="1">Bekijk open punten<',"dossier: knop Bekijk open punten");
  has(el("taxResult").innerHTML,'data-antwoord-open="1"',"stap 6: knop Bekijk open punten");
  has(strip(dh),m.open.tekst,"dossier: telling");
}

// 2. Poort dicht: Niet vastgesteld in de tegels, met de bestaande poortmelding en knop; geen [i].
{
  const {t,el}=boot();t.renderAll();
  const m=t.antwoordModel(), h=t.antwoordHtml("x");
  ok(!t.fiscalGate().ok,"lege toestand: poort dicht");
  ok(m.tegels[0].w==="Niet vastgesteld"&&m.tegels[1].w==="Niet vastgesteld","regime en belastbaar bedrag: Niet vastgesteld");
  ok(m.tegels.find(x=>x.l==="Kasstroom vóór heffingen").w==="Nog open","kasstroom: Nog open zonder bevestigde omzet en kosten");
  ok(m.tegels.length===3,"onbekende residentie: geen minimumheffing-tegel");
  has(h,"Niet vastgesteld:","poortmelding in het blok");
  has(h,"data-stap-terug=","knop naar het ontbrekende veld");
  hasNot(h,"info-knop","geen [i] zonder sociale aanname");
  has(strip(h),"Sociale lasten: niet vastgesteld.","sociale lasten niet vastgesteld");
  hasNot(t.dossierTekst().split("## Profiel")[0],"€ ","dossier: geen bedragen bovenaan bij dichte poort");
  ok(m.indicatief==="","geen label bij dichte poort");
}

// 3. Inwoner: geen minimumheffing-tegel; geen label bij een start in het parameterjaar.
{
  const {t}=boot();scenario(t,{},{residentie:"fr",start:"2026-09"});t.renderAll();
  const m=t.antwoordModel();
  ok(m.tegels.map(x=>x.l).join("|")==="Regime 2026|Belastbaar bedrag|Kasstroom vóór heffingen","resident: drie tegels: "+m.tegels.map(x=>x.l).join("|"));
  ok(m.indicatief==="","start 2026: geen label");
}

// 4. Sociale heffing in het startjaar: tarief uit Peil, status Aanname, uitleg met knop; elders ongewijzigd.
{
  const {t,el}=boot();scenario(t,LAAG);t.renderAll();
  const tax=t.taxCompute(), sc=t.socialCompute();
  ok(sc.amount!==null&&sc.aanname===true&&sc.startjaar===true,"startjaar: bedrag met aanname: "+sc.reason+" omzet "+t.taxCompute().omzet+" f "+t.taxCompute().chosen);
  ok(sc.rate===0.075&&Math.abs(sc.amount-tax.chosenBase*0.075)<1e-9,"sociaal stelsel eea (ander EU-stelsel): 7,5 procent prélèvement de solidarité over het belastbare bedrag, zoals buiten het startjaar");
  const peil=JSON.parse(fs.readFileSync(new URL("../peil/waarden.json",import.meta.url),"utf8"));
  const p=peil.parameters.find(x=>x.id==="p.fr.ps.taux_lmnp");
  ok(p&&p.waarde.inkomsten_2026===0.186,"p.fr.ps.taux_lmnp in Peil: 18,6 procent");
  const fr=boot();scenario(fr.t,LAAG,{sociaal:"fr"});fr.t.renderAll();
  const sf=fr.t.socialCompute();
  ok(sf.rate===0.186&&sf.aanname&&Math.abs(sf.amount-fr.t.taxCompute().chosenBase*0.186)<1e-9,"sociaal stelsel fr: 18,6 procent (Peil p.fr.ps.taux_lmnp) met Aanname");
  const on=boot();scenario(on.t,LAAG,{sociaal:"unknown"});on.t.renderAll();
  ok(on.t.socialCompute().amount===null,"sociaal stelsel onbekend: geen bedrag");
  const oh=on.t.antwoordHtml("x");
  has(strip(oh),"Sociale lasten: Nog onbekend","onbekend stelsel: Nog onbekend");
  has(oh,'data-stap-terug="sociaal"',"onbekend stelsel: knop naar het veld");
  // Boven de Urssaf-drempel (23.000 per jaar) geldt de bestaande behandeling, geen 18,6 procent.
  const hg=boot();scenario(hg.t,{omzetBron:"manual",omzet:60000,kanaalKosten:0},{sociaal:"fr"});hg.t.renderAll();
  ok(hg.t.socialCompute().amount===null&&/Drempel/.test(hg.t.socialCompute().reason),"boven de Urssaf-drempel: geen PS-bedrag, bestaande behandeling");
  const mc=boot();scenario(mc.t,{omzetBron:"manual",omzet:60000,kanaalKosten:0,socialMode:"micro"},{sociaal:"fr"});mc.t.renderAll();
  const sm=mc.t.socialCompute();
  ok(sm.kind==="micro"?sm.amount>0&&sm.aanname===true:sm.amount===null,"micro-social boven de drempel: cotisations (Aanname) of Niet vastgesteld, nooit 18,6");
  const h=t.antwoordHtml("x"), m=t.antwoordModel();
  has(strip(h),"Prélèvements sociaux (indicatief): "+eur(sc.amount)+" (7,5%)","sociale regel met bedrag en tarief");
  has(h,'class="status s-aanname"',"status Aanname");
  has(h,'class="info-knop"',"[i]-knop");
  has(h,'aria-expanded="false"',"[i]: aria-expanded dicht");
  const idU=/aria-controls="([^"]+)"/.exec(h)[1];
  ok(new RegExp('id="'+idU+'"[^>]* hidden').test(h),"uitleg bestaat en is dicht (hidden)");
  has(m.sociaal.uitleg,"tijdsevenredigheid","uitleg: tijdsevenredigheid");
  has(m.sociaal.uitleg,"sociale aansluiting","uitleg: sociale aansluiting");
  has(m.sociaal.uitleg,"Urssaf","uitleg: Urssaf");
  has(m.sociaal.uitleg,"ander EU-stelsel","uitleg: uitzondering EU-stelsel");
  has(t.dossierTekst(),"Prélèvements sociaux (indicatief): "+eur(sc.amount)+" (7,5%) [Aanname]","tekst: PS met Aanname"); 
  // Buiten het startjaar verandert niets: een volledig jaar rekent zoals voorheen.
  const b=boot();scenario(b.t,{...LAAG,startjaar:"nee"},{start:"2026-01"});b.t.renderAll();
  const sb=b.t.socialCompute();
  ok(!sb.aanname&&!sb.startjaar,"geen startjaar: geen aanname");
  hasNot(b.t.antwoordHtml("x"),"info-knop","geen [i] buiten het startjaar");
  // Situaties die ook in het startjaar Niet vastgesteld blijven.
  const l=boot();scenario(l.t,{...LAAG,status:"lmp"});l.t.renderAll();
  ok(l.t.socialCompute().amount===null,"LMP in het startjaar: Niet vastgesteld");
  const mi=boot();scenario(mi.t,{...LAAG,socialMode:"micro"});mi.t.renderAll();
  ok(mi.t.socialCompute().amount===null,"micro-social in het startjaar: Niet vastgesteld");
  const z=boot();scenario(z.t,{zfrrOk:"yes",zfrrVoorwaarden:"yes",zfrrDiensten:"yes",zfrrYear:1});z.t.state.tax.zfrrConfirmedV2=true;z.t.renderAll();
  if(z.t.taxCompute().zP>0) ok(z.t.socialCompute().amount===null,"ZFRR in het startjaar: Niet vastgesteld");
  // Poort dicht: geen bedrag.
  const d=boot();scenario(d.t,{btwBasis:"incl"});d.t.renderAll();
  ok(!d.t.fiscalGate().ok&&d.t.socialCompute().amount===null,"poort dicht: geen sociaal bedrag");
}

// 5. Startjaar- en regimewaarschuwing: één regel in het blok, jaren vet.
{
  const {t}=boot();scenario(t,{omzetBron:"manual",omzet:120000,kanaalKosten:0},{start:"2026-09"});t.renderAll();
  const w=t.startjaarMicroWaarschuwing();
  if(w){
    const h=t.antwoordHtml("x"), m=t.antwoordModel();
    ok(m.startjaar===w.kort&&w.tekst.startsWith(w.kort),"waarschuwing: kort deel is het begin van de volledige tekst");
    has(h,"<b>"+w.sy+"</b>","jaren vet in het blok");
    has(t.dossierTekst(),"**"+(w.sy+2)+"**","tekst: jaren vet");
  } else ok(true,"geen waarschuwing in dit scenario");
  const {t:t2}=boot();scenario(t2,{omzetBron:"manual",omzet:200000},{start:"2026-09",activiteit:"meuble_non",classificatie:"nog_niet"});t2.renderAll();
  const w2=t2.startjaarMicroWaarschuwing();
  if(w2) { has(t2.antwoordHtml("x"),"<b>"+(w2.sy+1)+"</b>","jaren vet (tweede scenario)"); ok(tel(strip(t2.antwoordHtml("x")),"vanaf "+(w2.sy+2))===1,"één regel waarschuwing in het blok"); }
}

// 6. Tekst: de Franse wettekst "de façon habituelle" heeft een vaste vertaling; geen vrije weergave "af en toe".
{
  hasNot(html,"af en toe","geen 'af en toe' meer in de tool");
  hasNot(html,"in de regel (de façon habituelle)","niet meer 'in de regel'");
  has(html,"Verhuur je regelmatig (de façon habituelle) een of meer kamers in je hoofdverblijf aan passanten die er niet wonen","vaste vertaling met de Franse term erbij (BOI-BIC-CHAMP-40-20 § 60 en § 170)");
  has(html,"BOI-BIC-CHAMP-40-20 § 60 en § 170","bron bij de kamervrijstelling");
  ok(tel(html,"de façon habituelle")===1,"de Franse term staat één keer in de tool");
}

// 7. ZFRR volgens Peil p.fr.gite.zfrr_voorwaarden: onder FRR+ ook bij micro-BIC, onder FRR alleen réel; FRR+ begint op 1 januari 2025.
{
  const basis=(o,cl)=>{ const b=boot();scenario(b.t,{...LAAG,startjaar:"nee",regime:"micro",zfrrOk:"yes",zfrrVoorwaarden:"yes",zfrrDiensten:"yes",zfrrYear:1,...o},{residentie:"fr",start:"2025-03",...cl});b.t.state.tax.zfrrConfirmedV2=true;b.t.renderAll();return b.t; };
  const t0=basis({zfrrZone:""}), tf=basis({zfrrZone:"frr"}), tp=basis({zfrrZone:"frr_plus"});
  const micro=t0.taxCompute().microBase;
  ok(micro>0&&t0.taxCompute().zMicro===undefined&&tf.taxCompute().microBase===micro,"zonder zone of onder FRR: micro-BIC krijgt geen ZFRR-vrijstelling");
  ok(tp.taxCompute().microBase===0&&tp.taxCompute().zMicro===1&&tp.taxCompute().chosenBase===0,"FRR+ jaar 1 tot en met 5: micro-grondslag volledig vrijgesteld");
  const j6=basis({zfrrZone:"frr_plus",zfrrYear:6});
  ok(Math.abs(j6.taxCompute().microBase-micro*0.25)<1e-9&&Math.abs(j6.taxCompute().chosenBase-micro*0.25)<1e-9,"FRR+ jaar 6: 75 procent vrijgesteld (afbouw uit Peil)");
  const rl=basis({zfrrZone:"frr_plus",regime:"reel"}), rf=basis({zfrrZone:"frr",regime:"reel"});
  ok(rl.taxCompute().chosenBase===rf.taxCompute().chosenBase,"régime réel: FRR en FRR+ geven dezelfde vrijstelling");
  has(strip(tp.antwoordHtml("x")),"Belastbaar bedrag","antwoordblok bij FRR+ micro");
  // Drie takken (art. 44 quindecies A, III CGI: elke FRR+-gemeente ligt ook in een FRR-zone).
  const m24=basis({zfrrZone:"frr_plus"},{start:"2024-10"}), r24=basis({zfrrZone:"frr_plus",regime:"reel"},{start:"2024-10"}), rF24=basis({zfrrZone:"frr",regime:"reel"},{start:"2024-10"});
  ok(m24.taxCompute().zMicro===undefined&&m24.taxCompute().microBase===m24.taxCompute().microVoorZfrr||m24.taxCompute().zMicro===undefined,"FRR+ met start 2024-10, micro: geen vrijstelling (FRR-regels, alleen réel)");
  ok(m24.taxCompute().chosenBase>0,"FRR+ met start 2024-10, micro: de volle micro-grondslag blijft belast");
  ok(r24.taxCompute().zP===1&&r24.taxCompute().chosenBase===rF24.taxCompute().chosenBase&&r24.taxCompute().chosenBase===0,"FRR+ met start 2024-10, réel: wel vrijstelling, gelijk aan FRR");
  const f25=basis({zfrrZone:"frr_plus"},{start:"2025-01"});
  ok(f25.taxCompute().zMicro===1&&f25.taxCompute().chosenBase===0,"FRR+ met start 2025-01: FRR+ (ook micro)");
  const frr24=basis({zfrrZone:"frr"},{start:"2024-07"});
  ok(frr24.taxCompute().zMicro===undefined&&frr24.taxCompute().microBase>0,"FRR met start 2024-07: alleen réel");
  const oud=basis({zfrrZone:"frr_plus",regime:"reel"},{start:"2024-03"}), oudM=basis({zfrrZone:"frr_plus"},{start:"2024-03"});
  ok(oud.taxCompute().zP===0&&oudM.taxCompute().zMicro===undefined&&oudM.taxCompute().microBase>0,"start vóór 1 juli 2024: geen vrijstelling uit deze tool");
  { const b=boot(); scenario(b.t,{...LAAG,startjaar:"nee",zfrrOk:"yes",zfrrVoorwaarden:"yes",zfrrDiensten:"yes",zfrrZone:"frr_plus"},{residentie:"fr",start:"2024-03"}); b.t.state.tax.zfrrConfirmedV2=true; b.t.renderAll(); has(b.el("zfrrNote").innerHTML,"eerdere regeling (ZRR); laat dit beoordelen","melding eerdere regeling (ZRR)"); has(b.el("zfrrNote").innerHTML,"Nog onbekend","status Nog onbekend"); }
  const na=basis({zfrrZone:"frr_plus"},{start:"2030-01"});
  ok(na.taxCompute().zP===0,"start na 31 december 2029: geen vrijstelling");
  hasNot(html,"Jaar 6 (75%)","afbouwpercentages niet meer vast in de html");
  has(html,'id="zfrrZone"',"veld Soort zone");
}
}finally{globalThis.Date=RealDate;}
console.log("GîteKompas V23 deel 1: "+n+" controles geslaagd.");

// Deel 2. Browser (390 en 1280 px): geen horizontale scroll, [i] en Bekijk open punten werken, axe zonder overtredingen (het Peil-label is de bekende uitzondering, zie CLAUDE.md).
const require=createRequire(import.meta.url);
const {chromium}=require("playwright");
const bestand=fileURLToPath(new URL("../index.html",import.meta.url));
let axeBron=null;
let axeRes=null; try{ axeRes=require.resolve("axe-core/axe.min.js"); }catch(e){}
for(const p of [process.env.AXE_PAD,axeRes,"/tmp/axe/node_modules/axe-core/axe.min.js"]){ if(p&&fs.existsSync(p)){ axeBron=fs.readFileSync(p,"utf8"); break; } }
zetJaar(2026);
const {t:ts}=boot();scenario(ts,LAAG);ts.renderAll();
const bewaard=staat(ts);
globalThis.Date=RealDate;
const browser=await chromium.launch();
try{
  for(const w of [390,1280]){
    const ctx=await browser.newContext({viewport:{width:w,height:800},locale:"nl-NL"});
    await ctx.addInitScript(s=>{ try{ if(!localStorage.getItem("gitekompas_v1")) localStorage.setItem("gitekompas_v1",s); }catch(e){} },bewaard);
    const page=await ctx.newPage();page.setDefaultTimeout(8000);
    const errs=[];page.on("pageerror",e=>errs.push(String(e)));
    await page.route(/.*/,r=>r.request().url().startsWith("file:")?r.continue():r.abort());
    await page.goto("file://"+bestand+"#stap-6");
    await page.waitForFunction(()=>!document.getElementById("stap-6").hidden);
    const kaart=page.locator("#stap-6 [data-antwoord]");
    ok(await kaart.count()===1&&await kaart.isVisible(),w+": stap 6: antwoordblok zichtbaar");
    const kol=await kaart.locator(".antwoord-tegels").evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(" ").length);
    ok(w<700?kol===2:kol>=2&&kol<=4,w+": tegels in "+kol+" kolommen");
    const rand=await kaart.evaluate(e=>{const c=getComputedStyle(e);return c.borderTopWidth+"|"+c.borderTopColor+"|"+c.borderTopLeftRadius;});
    ok(rand==="2px|rgb(128, 0, 0)|12px",w+": rand 2px maroon, radius 12 ("+rand+")");
    const tegel=await kaart.locator(".antwoord-tegel").first().evaluate(e=>({bg:getComputedStyle(e).backgroundColor,l:getComputedStyle(e.querySelector("span")).fontSize,v:getComputedStyle(e.querySelector("strong")).fontSize}));
    ok(tegel.bg==="rgb(246, 236, 232)"&&tegel.l==="12px"&&tegel.v==="16px",w+": tegel: tint, label 12px, waarde 16px ("+JSON.stringify(tegel)+")");
    ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),w+": stap 6: geen horizontale scroll");
    // [i]
    const i=kaart.locator(".info-knop");
    ok(await i.count()===1,w+": [i]-knop aanwezig");
    const box=await i.boundingBox();ok(box.width>=44&&box.height>=44,w+": [i] minstens 44 px ("+box.width+"x"+box.height+")");
    const uitleg=kaart.locator(".antwoord-uitleg");
    ok(!(await uitleg.isVisible())&&(await i.getAttribute("aria-expanded"))==="false",w+": uitleg dicht");
    await i.click();
    ok(await uitleg.isVisible()&&(await i.getAttribute("aria-expanded"))==="true",w+": [i] klapt de uitleg inline uit");
    ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),w+": uitgeklapt: geen horizontale scroll");
    await i.focus();await page.keyboard.press("Enter");
    ok(!(await uitleg.isVisible())&&(await i.getAttribute("aria-expanded"))==="false",w+": [i] met toetsenbord weer dicht");
    // axe in het blok
    if(axeBron){
      await page.evaluate(axeBron);
      const res=await page.evaluate(async()=>{const r=await axe.run(document.querySelector("#stap-6 [data-antwoord]"));return r.violations.map(v=>v.id+": "+v.nodes.length);});
      ok(res.length===0,w+": axe op het antwoordblok in stap 6: "+res.join(", "));
      const hele=await page.evaluate(async()=>{const r=await axe.run(document.getElementById("stap-6"));return r.violations.map(v=>v.id+": "+v.nodes.map(x=>x.target.join(" ")).filter(x=>x!==".peil-stempel").join(" | ")).filter(x=>!/: $/.test(x));});
      ok(hele.length===0,w+": axe op hele stap 6: "+hele.join(", "));
    }
    // Bekijk open punten: springt naar Waar sta je in het dossier.
    await kaart.locator("[data-antwoord-open]").click();
    await page.waitForFunction(()=>!document.getElementById("stap-7").hidden);
    ok(await page.evaluate(()=>{const e=document.getElementById("dossierWaar"),r=e.getBoundingClientRect();return r.top<window.innerHeight&&r.bottom>0;}),w+": Waar sta je in beeld");
    ok(await page.evaluate(()=>document.activeElement&&document.activeElement.closest("#dossierWaar")!==null),w+": focus op Waar sta je");
    // Het dossier heeft hetzelfde blok bovenaan.
    const dk=page.locator("#report [data-antwoord]");
    ok(await dk.count()===1,w+": dossier: antwoordblok");
    ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),w+": dossier: geen horizontale scroll");
    ok((await dk.locator(".antwoord-tegel strong").allInnerTexts()).join("|")===(await (async()=>{await page.evaluate(()=>{location.hash="#stap-6";});await page.waitForFunction(()=>!document.getElementById("stap-6").hidden);return page.locator("#stap-6 [data-antwoord] .antwoord-tegel strong").allInnerTexts();})()).join("|"),w+": dossier en stap 6: dezelfde tegels");
    await page.evaluate(()=>{location.hash="#stap-7";});
    await page.waitForFunction(()=>!document.getElementById("stap-7").hidden);
    if(axeBron){
      await page.evaluate(axeBron);
      const res=await page.evaluate(async()=>{const r=await axe.run(document.querySelector("#report [data-antwoord]"));return r.violations.map(v=>v.id+": "+v.nodes.length);});
      ok(res.length===0,w+": axe op het antwoordblok in het dossier: "+res.join(", "));
      const hele=await page.evaluate(async()=>{const r=await axe.run(document.getElementById("stap-7"));return r.violations.map(v=>v.id+": "+v.nodes.map(x=>x.target.join(" ")).filter(x=>x!==".peil-stempel").join(" | ")).filter(x=>!/: $/.test(x));});
      ok(hele.length===0,w+": axe op heel stap 7: "+hele.join(", "));
    }
    ok(errs.length===0,w+": geen scriptfouten: "+errs.join("; "));
    await ctx.close();
  }
}finally{await browser.close();}
console.log("GîteKompas V23: "+n+" controles geslaagd"+(axeBron?" (met axe)":" (zonder axe: axe-core niet gevonden)")+".");
