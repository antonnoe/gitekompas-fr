// Regressietests V3: startjaar, sociaal "Onbekend", rapport zonder invoer, kwaadaardige localStorage en V1-migratie.
// Draaien: node tests/v3.test.mjs (geen netwerk, geen afhankelijkheden). Verwachtingen zijn met de hand berekend.
import fs from "node:fs";
const html=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
const config=fs.readFileSync(new URL("../peil-config.js",import.meta.url),"utf8");
const script=html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]));
const init='  load();\n  setTab("t1");\n  renderAll();';
if(!script.includes(init))throw Error("test hook missing");
const expose=script.replace(init,init+'\n  window.test={state,renderAll,marketingCompute,revenueCompute,cashflowCompute,taxCompute,socialCompute,qualityScore,hasTab1,startjaarConflict};');

// Start een eigen exemplaar van de tool met een opgegeven localStorage-inhoud (object met sleutel gitekompas_v1 als tekst).
function boot(stored,{failSave=false}={}){
  const win={};new Function("window",config)(win);
  const elements=new Map();
  const make=()=>({value:"",innerHTML:"",textContent:"",hidden:false,style:{},classList:{add(){},remove(){}},addEventListener(){},setAttribute(){},appendChild(){}});
  const doc={getElementById:id=>{if(!ids.has(id))throw Error("DOM id missing "+id);if(!elements.has(id))elements.set(id,make());return elements.get(id)},querySelectorAll:()=>[],createElement:()=>make()};
  const store={...stored};
  const ls={getItem:k=>Object.hasOwn(store,k)?store[k]:null,setItem(k,v){if(failSave)throw Error("quota");store[k]=v},removeItem(k){delete store[k]}};
  new Function("window","document","localStorage",expose)(win,doc,ls);
  return {t:win.test,el:id=>elements.get(id),store};
}
const cur=new Date().getFullYear();
let n=0;const ok=(v,m)=>{n++;if(!v)throw Error("FOUT: "+m)};
const sec=(h,id)=>{const a=h.indexOf('id="'+id+'"'),b=h.indexOf('<!--/'+id+'-->');if(a<0||b<a)throw Error('sectie ontbreekt: '+id);return h.slice(a,b);};
const volledig=(t,sociaal="fr")=>{
  Object.assign(t.state.context,{residentie:"fr",sociaal,activiteit:"meuble_classe",start:"2024-12",adres:"test",confirmedAddress:"test",commune:"test",insee:"12345"});
  Object.assign(t.state.project,{confirmed:"yes",eigenGebruik:0,unitCount:1});
  Object.assign(t.state.financials,{confirmed:"yes",opexEnergie:1000});
  // V22: een lege kostenpost blijft Dat weet ik nog niet, ook na bevestiging. Dit profiel zet elke andere post bewust op Werkelijk nul (eigen keuze), zodat het een volledig profiel zonder open punten blijft.
  ["opexInternet","opexVerz","opexSchoon","opexOnderhoud","opexAdmin","opexCFE","opexOverig"].forEach(k=>{ t.state.financials.opexStatus[k]="nul"; });
  Object.assign(t.state.marketing,{confirmed:"yes",avgPrice:100,occMid:40,occLow:20,occHigh:60,shareAirbnb:100,shareBooking:0,shareDirect:0,feeAirbnb:10,blockDays:0});
  Object.assign(t.state.tax,{omzetBron:"mid",regime:"micro",omzetVorig:10000,householdScope:"yes",socialMode:"patrimoine"});
  // Stap 1, 2 en 6 zijn bevestigd: een volledig profiel heeft geen open punten (dossierPunten telt onbevestigde stappen mee).
  Object.assign(t.state.stappen.bevestigd,{1:"2026-12-05",2:"2026-12-05",6:"2026-12-05"});
};

// 1. Startjaar (GK-001). Start juli van het huidige jaar = 1 juli t/m 31 december = 31+31+30+31+30+31 = 184 dagen.
// Geen eigen gebruik, geen blokkade: 184 nachten x 30% = 55,2 -> 55 nachten x 100 = 5.500; commissie 15% = 825.
{
  const {t,el}=boot({});
  volledig(t);
  Object.assign(t.state.context,{start:`${cur}-07`});
  Object.assign(t.state.marketing,{occMid:30,feeAirbnb:15});
  t.state.tax.startjaar="start";
  const m=t.marketingCompute();
  ok(m.availableDays===184,"184 exploitatiedagen in het startjaar");
  ok(m.mid.nightsSold===55,"55 verkochte nachten");
  ok(t.revenueCompute().gross===5500,"omzet startjaar 5.500");
  ok(Math.abs(t.revenueCompute().gross/11000-184/365)<0.01,"omzet is circa 184/365 van de jaarwaarde");
  ok(t.revenueCompute().fees===825,"commissie 15% van 5.500");
  const a=t.taxCompute().microAccess;
  ok(a.startjaar===true&&a.omgerekend===null,"jaarvoorspelling wordt niet omgerekend");
  ok(!/omgerekend naar een vol jaar/i.test(a.note)&&!/21\.8/.test(a.note),"melding noemt geen omgerekende waarde");
  ok(/voorspelling/.test(a.note)&&/365 dagen/.test(a.note),"melding legt kort uit wanneer omrekenen wel geldt");
  // Startjaar-veld op "nee" terwijl de startmaand dit jaar is: geen stille proratie meer (V5), wel een waarschuwing; niets stilzwijgend gewijzigd.
  t.state.tax.startjaar="nee";
  ok(t.marketingCompute().availableDays===365,"bij nee geen proratie, ook niet stilzwijgend");
  ok(t.startjaarConflict()&&/waarschijnlijk: Ja, dit is het startjaar/.test(t.startjaarConflict()),"waarschuwing bij tegenstrijdige invoer (tekst van de hulpregel)");
  ok(t.state.tax.startjaar==="nee","het veld startjaar is niet aangepast");
  t.renderAll();ok(el("startjaarWarn").innerHTML.includes("waarschijnlijk"),"waarschuwing zichtbaar in stap 2");
  t.state.tax.startjaar="start";ok(t.startjaarConflict()===null,"geen waarschuwing als de invoer klopt");
  // Start in een eerder jaar: volledig jaar, 365 nachten.
  t.state.context.start=`${cur-1}-01`;t.state.tax.startjaar="na";
  ok(t.marketingCompute().availableDays===365,"jaar na het startjaar rekent een vol jaar");
  // Werkelijke deelomzet die de gebruiker zelf invoert wel omrekenen: 9.000 over 153 dagen (1 aug t/m 31 dec) -> 9.000 x 365 / 153 = 21.470,59.
  t.state.context.start=`${cur}-08`;t.state.tax.startjaar="start";t.state.tax.omzetBron="manual";t.state.tax.omzet=9000;
  ok(Math.abs(t.taxCompute().microAccess.omgerekend-21470.59)<0.01,"werkelijke deelomzet wel omgerekend");
}

// 2. Sociaal stelsel "Onbekend" (GK-004): Stap 1 en 2 telt als afgerond (30 punten), sociale lasten blijven "niet vastgesteld".
{
  const {t}=boot({});
  ok(t.qualityScore()===0,"lege sessie 0 punten");
  Object.assign(t.state.context,{residentie:"non",sociaal:"unknown",activiteit:"meuble_classe",start:"2026-07"});
  ok(t.hasTab1()&&t.qualityScore()===30,"Stap 1 en 2 met Onbekend is 30 punten");
  const b=boot({});volledig(b.t,"unknown");
  ok(b.t.qualityScore()===100,"alle tabs bevestigd met Onbekend geeft 100");
  ok(b.t.socialCompute().amount===null&&b.t.socialCompute().kind==="unknown","sociale lasten niet vastgesteld bij Onbekend");
  const c=boot({});volledig(c.t,"fr");ok(Math.abs(c.t.socialCompute().amount-0.186*7300)<1e-6,"controle: Frans stelsel rekent wel (18,6% van 7.300)");
}

// 3. Rapport zonder invoer (GK-003): geen bedrag als kerncijfer, vaste regel Voorlopig, één versie, leesbare waarden.
{
  const {t,el}=boot({});
  const kpi=sec(el("report").innerHTML,"reportKPIs");
  ok(!kpi.includes("20.000")&&!/€\s*\d/.test(kpi),"geen bedrag in de kerncijfers");
  ok((kpi.match(/Nog open/g)||[]).length>=3,"kerncijfers zeggen Nog open");
  ok(!sec(el("report").innerHTML,"reportCashflow").includes("20.000"),"geen voorbeeldomzet in de cashflow");
  ok(!sec(el("report").innerHTML,"reportTax").includes("20.000")&&!sec(el("report").innerHTML,"reportFin").match(/€\s*\d/),"geen bedragen in fiscaal en financien");
  ok(sec(el("report").innerHTML,"reportDraft").includes("Voorlopig, onbevestigd"),"vaste regel Voorlopig, onbevestigd");
  const code=html.match(/const VERSION = "([^"]+)"/)[1];
  ok(sec(el("report").innerHTML,"reportMeta").split(code).length===2,"één versiebron: de versie staat precies één keer in het dossier");
  ok(!sec(el("report").innerHTML,"reportMeta").includes("Toolversie"),"versie staat niet dubbel in het rapport");
  ok(!/\(V1\)|V1 werkt/.test(html),"geen V1-teksten meer");
  ok(!/Tab 7 —/.test(html),"geen kop Tab 7 in het rapport");
  ok(/<h1 id="stap-7-kop" class="no-print"/.test(html),"kop boven het rapport valt weg bij printen");
  // Enumwaarden leesbaar: gemengd profiel, EU/EER-stelsel.
  Object.assign(t.state.context,{residentie:"fr",sociaal:"eea",activiteit:"meuble_classe",start:"2024-12"});t.renderAll();
  const kv=sec(el("report").innerHTML,"reportKV");
  ok(!/\b(mixed|seasonal|yearround|eea)\b/.test(kv),"geen ruwe enumwaarden in het rapport");
  ok(kv.includes("Ander EU/EER-stelsel")&&kv.includes("Gemengd"),"leesbare Nederlandse waarden");
  // Volledige invoer: omzet 365 x 40% = 146 nachten x 100 = 14.600; geen voorlopig-regel.
  const v=boot({});volledig(v.t);Object.assign(v.t.state.context,{soort:"meuble",classificatie:"geclassificeerd"});v.t.state.hulp.status["context.soort"]="bevestigd";v.t.state.hulp.status["context.classificatie"]="bevestigd";v.t.state.hulp.status["tax.depPct"]="bevestigd";v.t.state.marketing.prijsBron="aanname";v.t.state.marketing.bezettingBron="aanname";v.t.state.hulp.status["marketing.prijsBron"]="aanname";v.t.state.hulp.status["marketing.bezettingBron"]="aanname";v.t.renderAll(); // V18: de banner Alle invoer bevestigd vraagt ook dat er geen open beslissingen zijn
  ok(!sec(v.el("report").innerHTML,"reportDraft").includes("Voorlopig, onbevestigd"),"geen voorlopig-regel bij 100 punten");ok(sec(v.el("report").innerHTML,"reportDraft").includes("Alle invoer bevestigd")&&sec(v.el("report").innerHTML,"reportDraft").includes("blijft indicatief"),"neutrale regel bij 100 punten");
  ok(sec(v.el("report").innerHTML,"reportKPIs").includes("14.600"),"bevestigde omzet wel als kerncijfer");
}

// 4. Kwaadaardige localStorage (GK-007).
{
  const x='<img src=x onerror=alert(1)>';
  const evil={schema:2,journey:"<script>",__proto__x:1,
    context:{residentie:"fr",sociaal:x,activiteit:"meuble_classe",start:"2026-07",adres:"a",confirmedAddress:"a",commune:x,insee:"<script>alert(2)</script>",dep:x,groep8:"no",evil:"ja"},
    project:{pax:x,kamers:x,badkamers:x,jaarrond:x,unitCount:1,confirmed:"yes",strategieNote:x,eigenGebruik:0},
    financials:{purchase:"abc"},tax:{omzet:"abc",omzetVorig:x},marketing:{avgPrice:1e999}};
  const raw=JSON.stringify(evil).replace('"__proto__x"','"__proto__"').replace('"evil":"ja"','"evil":"ja","__proto__":{"gepollueerd":true}');
  const {t,el}=boot({gitekompas_v1:raw});
  ok(({}).gepollueerd===undefined&&t.state.context.gepollueerd===undefined,"geen prototype-vervuiling");
  ok(Object.getPrototypeOf(t.state.context)===Object.prototype&&!Object.hasOwn(t.state.context,"evil"),"onbekende sleutels genegeerd");
  ok(t.state.context.sociaal===""&&t.state.project.jaarrond==="mixed","onbekende keuzewaarden genegeerd");
  ok(t.state.project.pax===4&&t.state.tax.omzet===20000&&t.state.financials.purchase===0,"getallen moeten een eindig getal zijn");
  ok(t.state.marketing.avgPrice===120,"Infinity genegeerd");
  t.state.context.sociaal="fr";t.renderAll(); // sociaal is een keuzeveld; de kaart bestaat zodra Stap 1 en 2 compleet is
  const cc=el("contextCard").innerHTML,sc=el("strategieCard").innerHTML;
  ok(cc.includes("&lt;img")&&!/<img|<script/.test(cc),"contextkaart escapet alle velden");
  ok(sc.includes("&lt;img")&&!/<img|<script/.test(sc),"strategiekaart escapet de notitie");
  for(const id of ["reportKV","reportAssumptions","reportTax","reportFin","sideStatus","dashMetrics"])ok(!/<img|<script/.test(id.startsWith("report")?sec(el("report").innerHTML,id):el(id).innerHTML),"geen ruwe html in "+id);
}

// 5. V1-migratie, schemaversie en opslagfout (GK-008).
{
  const v1={journey:"start",context:{residentie:"fr",sociaal:"fr",activiteit:"meuble_classe",start:"2024-05"},project:{unitCount:2},financials:{purchase:100000},tax:{omzet:48000,zfrrOk:"yes"},marketing:{avgPrice:90}};
  const {t,el,store}=boot({gitekompas_v1:JSON.stringify(v1)});
  ok(el("storeNotice").innerHTML.includes("Je eerdere gegevens zijn geladen; bevestig ze opnieuw")&&el("storeNotice").hidden===false,"melding bij V1-gegevens");
  ok(t.state.tax.omzet===48000&&t.state.financials.purchase===100000&&t.state.project.unitCount===2,"V1-gegevens zijn geladen");
  ok(t.state.tax.zfrrVoorwaarden==="unknown"&&t.revenueCompute().label==="Onbevestigde voorbeeldomzet","V1 is niet als bevestigd overgenomen");
  ok(JSON.parse(store.gitekompas_v1).schema===4,"opgeslagen toestand heeft schemaversie 4");
  const again=boot({gitekompas_v1:store.gitekompas_v1});
  ok(again.el("storeNotice").hidden===true&&again.el("storeNotice").innerHTML==="","melding komt eenmalig: niet opnieuw bij schema 3");
  const f=boot({},{failSave:true});
  ok(f.el("storeNotice").hidden===false&&f.el("storeNotice").innerHTML.includes("Opslaan in deze browser is mislukt"),"zichtbare melding bij mislukte opslag");
  ok(/if\(!confirm\(/.test(html.slice(html.indexOf('$("btnReset")'),html.indexOf('$("btnReset")')+300)),"Reset vraagt bevestiging");
}
console.log("GîteKompas V3: "+n+" controles geslaagd.");
