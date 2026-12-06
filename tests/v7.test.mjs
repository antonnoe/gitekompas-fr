// Regressietests V7: één exploitatieperiode (jaar en dagen), blokkade bij tegenstrijdig startjaar, prognose versus fiscaal parameterjaar,
// btw incl. blokkeert fiscaal en sociaal, fiscalGate() per voorwaarde, micro-toegang onzeker.
// Draaien: node tests/v7.test.mjs (geen netwerk, geen afhankelijkheden). Verwachtingen zijn met de hand berekend.
import fs from "node:fs";
const html=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
const config=fs.readFileSync(new URL("../peil-config.js",import.meta.url),"utf8");
const script=html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]));
const init='  load();\n  setTab("t1");\n  renderAll();';
if(!script.includes(init))throw Error("test hook missing");
const expose=script.replace(init,init+'\n  window.test={state,renderAll,taxCompute,socialCompute,lmpCheck,cashflowCompute,marketingCompute,revenueCompute,breakEvenCompute,fiscalGate,exploitatiePeriode,startjaarConflict};');

const RealDate=Date;
// Klok vastzetten: new Date() zonder argumenten geeft 1 juni van het opgegeven jaar.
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
const sec=(h,id)=>{const a=h.indexOf('id="'+id+'"'),b=h.indexOf('<!--/'+id+'-->');if(a<0||b<a)throw Error('sectie ontbreekt: '+id);return h.slice(a,b);};
const near=(a,b,m,tol=0.01)=>ok(Math.abs(a-b)<=tol,m+" (kreeg "+a+", verwacht "+b+")");
const has=(s,x,m)=>ok(String(s).includes(x),m+" (mist: "+x+")");
const hasNot=(s,x,m)=>ok(!String(s).includes(x),m+" (staat er toch in: "+x+")");
const strip=s=>String(s).replace(/<[^>]*>/g,"").replace(/&amp;/g,"&").replace(/&#39;|&#x27;|&#039;/g,"'");
const codes=t=>t.fiscalGate().reasons.map(r=>r.code);

// Volledig bevestigd profiel, klok 2026 (parameterjaar 2026): startmaand 2024-12, 'nee' (consistent), micro met omzet vorig jaar onder de grens.
// Omzet realistisch: 365 dagen x 40% = 146 nachten x 100 = 14.600; kanaalkosten 10% = 1.460; kosten 1.000. Micro-basis 14.600 - 50% = 7.300; sociaal 18,6% = 1.357,80.
const volledig=(t,o={})=>{
  Object.assign(t.state.context,{residentie:"fr",sociaal:"fr",activiteit:"meuble_classe",start:"2024-12",adres:"test",confirmedAddress:"test",commune:"test",insee:"12345"});
  Object.assign(t.state.project,{confirmed:"yes",eigenGebruik:0,unitCount:1});
  Object.assign(t.state.financials,{confirmed:"yes",opexEnergie:1000});
  Object.assign(t.state.marketing,{confirmed:"yes",avgPrice:100,occMid:40,occLow:20,occHigh:60,shareAirbnb:100,shareBooking:0,shareDirect:0,feeAirbnb:10,blockDays:0});
  Object.assign(t.state.tax,{omzetBron:"mid",regime:"micro",omzetVorig:10000,householdScope:"yes",socialMode:"patrimoine",startjaar:"nee",btwBasis:"excl"});
  Object.assign(t.state.tax,o);
};

try{
zetJaar(2026);

// 0. Basis: vastgesteld profiel geeft bedragen.
{
  const {t,el}=boot();volledig(t);t.renderAll();
  ok(t.fiscalGate().ok&&t.fiscalGate().reasons.length===0,"volledig profiel: poort open");
  ok(t.exploitatiePeriode().jaar===2026&&t.exploitatiePeriode().dagen===365,"'nee': huidig kalenderjaar, 365 dagen");
  near(t.taxCompute().chosenBase,7300,"micro-basis 7.300");
  near(t.socialCompute().amount,1357.8,"sociale lasten 18,6% van 7.300");
  has(el("taxResult").innerHTML,"7.300","Stap 6 toont de basis");
  has(strip(sec(el("report").innerHTML,"reportKPIs")),"€ 7.300","rapport toont de basis");
  hasNot(el("taxResult").innerHTML,"Niet vastgesteld:","geen blokkademelding");
}

// 1a. Startjaar 2027-07 met 'start' (klok 2026): 184 dagen (juli t/m december = 31+31+30+31+30+31).
// Omzet manual 10.000, kosten 6.000, lening 100.000 tegen 0% over 10 jaar (10.000 per jaar), CAPEX 36.500 met 10% afschrijving (3.650 per jaar),
// eigen gebruik 10% en huurwaarde 100 per nacht (standaard de nachtprijs), LMNP, régime réel.
{
  const {t,el}=boot();volledig(t,{startjaar:"start",regime:"reel",omzetBron:"manual",omzet:10000,kanaalKosten:0,omzetVorig:null});
  Object.assign(t.state.context,{start:"2027-07"});
  Object.assign(t.state.project,{eigenGebruik:10});
  Object.assign(t.state.financials,{opexEnergie:6000,finLening:100000,finRente:0,finJaren:10,capexRenov:36500});
  t.state.tax.depPct=10;t.renderAll();
  const p=t.exploitatiePeriode();
  ok(p.jaar===2027&&p.dagen===184,"exploitatiejaar 2027, 184 dagen");
  ok(t.startjaarConflict()===null,"2027-07 met 'start' bij klok 2026: geen tegenstrijdigheid");
  const rc=t.taxCompute().rc;
  near(rc.eigenDagen,18.4,"eigen gebruik: 184 x 0,10 = 18,4 dagen (niet 36,5)");
  near(rc.valeurLocative,1840,"huurwaarde = 184 x 0,10 x 100 = 1.840");
  near(t.taxCompute().opex,6000*184/365,"kosten naar rato: 3.024,66");
  near(t.cashflowCompute().debt,10000*184/365,"leninglast naar rato: 5.041,10");
  near(rc.interest,0,"leningrente 0 bij 0%");
  near(rc.dep,3650*184/365,"afschrijving naar rato: 1.840");
  // Résultaat: 10.000 + 1.840 huurwaarde - 3.024,66 kosten - 1.840 afschrijving = 6.975,34.
  near(rc.raw,10000+1840-6000*184/365-1840,"réel basis 6.975,34");
  ok(t.marketingCompute().availableDays===166,"beschikbare nachten: 329 x 184/365 = 165,9 -> 166");
  // Prognose blijft, fiscaal niet.
  ok(t.revenueCompute().gross===10000,"omzetprognose blijft beschikbaar");
  near(t.cashflowCompute().cash,10000-6000*184/365-10000*184/365,"cashflow blijft beschikbaar: 1.934,25");
  // Sinds taak 1A (indicatief rekenen): een prognosejaar na het parameterjaar sluit de poort niet meer; de uitkomst is indicatief en gelabeld. Uitgebreid in tests/v20.test.mjs.
  const LABEL="Indicatief: berekend met de laatst vastgestelde waarden (micro en sociale lasten 2026, barème inkomstenbelasting inkomsten 2025); de waarden voor 2027 zijn nog niet vastgesteld.";
  ok(codes(t).length===0&&t.fiscalGate().ok,"prognosejaar na het parameterjaar: geen blokkade meer");
  ok(t.fiscalGate().indicatief&&t.fiscalGate().indicatief.tekst===LABEL,"label met parameterjaar en prognosejaar");
  { const sc=t.socialCompute(); ok(sc.aanname===true&&sc.startjaar===true&&Math.abs(sc.amount-t.taxCompute().chosenBase*0.186)<1e-9,"sociale lasten in het startjaar (v23): Peil-tarief 18,6 procent over het belastbare bedrag, status Aanname"); }
  has(strip(el("taxResult").innerHTML),LABEL,"Stap 6: label met jaren");
  has(strip(el("taxResult").innerHTML),"6.975","Stap 6: belastbare basis als bedrag");
  has(strip(sec(el("report").innerHTML,"reportKPIs")),"Belastbare basis (gekozen)€ 6.975","rapport: basis als bedrag");
  // Besluit herstelronde 2: het label staat één keer, bovenaan de dossiersamenvatting (niet meer in de belastingsectie).
  ok(strip(sec(el("report").innerHTML,"dossierAntwoord")).split(LABEL).length-1===1&&strip(el("report").innerHTML).split(LABEL).length-1===1&&!strip(sec(el("report").innerHTML,"reportTax")).includes(LABEL),"rapport (v23): label één keer, bovenaan in het Kort antwoord");
  has(el("dashNote").textContent,LABEL,"dashboard: label");
  has(strip(sec(el("report").innerHTML,"reportCashflow")),"€ 1.934","rapport: cashflow-prognose blijft zichtbaar");
  // Zonder start van 'start' (365 dagen, ander jaar): eigen gebruik over 365 dagen.
  t.state.tax.startjaar="nee";t.state.context.start="2024-12";
  near(t.taxCompute().rc.eigenDagen,36.5,"zonder startjaar: 365 x 0,10 = 36,5 dagen");
  near(t.taxCompute().rc.dep,3650,"zonder startjaar: afschrijving volledig");
}

// 1b. Tegenstrijdige startjaarinstelling blokkeert belastbare basis en sociale lasten; het veld wordt niet aangepast.
{
  const gevallen=[["2026-07","nee"],["2026-07","na"],["2025-03","nee"],["2024-12","na"],["2027-03","nee"]];
  for(const [start,v] of gevallen){
    const {t,el}=boot();volledig(t);t.state.context.start=start;t.state.tax.startjaar=v;t.renderAll();
    ok(t.startjaarConflict()!==null,`${start} met '${v}' bij klok 2026 is tegenstrijdig`);
    ok(codes(t).includes("startjaar"),`${start}/${v}: reden startjaar`);
    ok(t.socialCompute().amount===null,`${start}/${v}: sociale lasten niet vastgesteld`);
    has(strip(el("taxResult").innerHTML),"Tegenstrijdige startjaarinstelling: los dit op in stap 2",`${start}/${v}: rode melding in Stap 2`);
    has(el("taxResult").innerHTML,'class="alert danger"',`${start}/${v}: melding is rood`);
    has(el("taxResult").innerHTML,"Niet vastgesteld",`${start}/${v}: Niet vastgesteld`);
    has(strip(sec(el("report").innerHTML,"reportKPIs")),"Belastbare basis (gekozen)Niet vastgesteld",`${start}/${v}: rapport`);
    has(strip(sec(el("report").innerHTML,"reportDraft")),"Tegenstrijdige startjaarinstelling: los dit op in stap 2",`${start}/${v}: melding in rapport`);
    ok(t.state.tax.startjaar===v&&t.state.context.start===start,`${start}/${v}: veld niet stilzwijgend aangepast`);
    ok(t.revenueCompute().gross>0,`${start}/${v}: omzetprognose blijft`);
  }
  // Consistente combinaties zijn niet geblokkeerd door het startjaar.
  for(const [start,v] of [["2024-12","nee"],["2025-03","na"],["2026-07","start"],["2027-03","start"]]){
    const {t}=boot();volledig(t);t.state.context.start=start;t.state.tax.startjaar=v;
    ok(!codes(t).includes("startjaar"),`${start} met '${v}': geen startjaarblokkade`);
  }
  // Exploitatiejaar volgt het veld: 'na' bij 2025-03 is 2026 (gelijk aan het parameterjaar), 'start' bij 2027-03 is 2027.
  {const {t}=boot();volledig(t);t.state.context.start="2025-03";t.state.tax.startjaar="na";
    ok(t.exploitatiePeriode().jaar===2026&&t.exploitatiePeriode().dagen===365,"'na': startjaar + 1, 365 dagen");ok(t.fiscalGate().ok,"'na' in het parameterjaar: poort open");}
  // Klok 2027: 'nee' is dan exploitatiejaar 2027, ander dan het parameterjaar 2026: prognose.
  zetJaar(2027);
  {const {t}=boot();volledig(t);t.state.context.start="2025-03";t.state.tax.startjaar="nee";
    ok(t.exploitatiePeriode().jaar===2027,"klok 2027, 'nee': exploitatiejaar 2027");
    ok(codes(t).length===0,"klok 2027: geen blokkade, wel indicatief");
    has(t.fiscalGate().indicatief.tekst,"micro en sociale lasten 2026, barème inkomstenbelasting inkomsten 2025); de waarden voor 2027 zijn nog niet vastgesteld","label met parameterjaar uit GK.MICRO_JAAR");}
  // Een prognosejaar vóór het parameterjaar blijft blokkeren.
  {const {t}=boot();volledig(t);t.state.context.start="2025-03";t.state.tax.startjaar="start";
    ok(codes(t).includes("jaar")&&!t.fiscalGate().ok,"prognosejaar vóór het parameterjaar blijft geblokkeerd");}
  zetJaar(2026);
}

// 2. Btw: 'incl' blokkeert alles fiscaal en sociaal; 'excl' niet. De prognose blijft.
{
  const BTW="Omzet incl. btw is niet omgerekend naar omzet excl. btw: voer prijzen excl. btw in en kies excl. btw";
  const {t,el}=boot();volledig(t);t.state.context.residentie="non";t.renderAll();
  ok(t.fiscalGate().ok,"excl. btw: poort open");
  near(t.socialCompute().amount,1357.8,"excl. btw: sociale lasten");
  has(strip(el("taxResult").innerHTML),"Niet-resident, minimumheffing (art. 197 A CGI): € ","excl. btw: minimumheffing als bedrag");
  t.state.tax.btwBasis="incl";t.renderAll();
  ok(codes(t).join()==="btw","incl. btw: enige reden is btw");
  ok(t.fiscalGate().reasons[0].text===BTW,"tekst van de btw-melding");
  ok(t.socialCompute().amount===null&&t.lmpCheck()===null,"incl. btw: sociaal en LMP-toets niet vastgesteld");
  has(strip(el("taxResult").innerHTML),BTW,"Stap 6: melding");
  has(strip(el("taxResult").innerHTML),"Niet-resident, minimumheffing (art. 197 A CGI): Niet vastgesteld","minimumheffing Niet vastgesteld");
  has(strip(sec(el("report").innerHTML,"reportTax")),"Niet-resident, minimumheffing (art. 197 A CGI): Niet vastgesteld","rapport: minimumheffing Niet vastgesteld");
  hasNot(el("taxResult").innerHTML,"7.300","geen micro-basis als bedrag");
  has(strip(sec(el("report").innerHTML,"reportKPIs")),"Belastbare basis (gekozen)Niet vastgesteld","rapport: basis");
  has(strip(el("socialResult").innerHTML),"Sociale lasten: niet vastgesteld","sociale module");
  has(el("btwWarn").innerHTML,"Prijzen incl. btw","bestaande btw-waarschuwing blijft");
  ok(t.revenueCompute().gross===14600,"omzetprognose blijft 14.600");
  ok(Number.isFinite(t.cashflowCompute().cash),"cashflow blijft beschikbaar");
  has(strip(sec(el("report").innerHTML,"reportCashflow")),"€ ","cashflow zichtbaar in rapport");
}

// 3. Elke ontbrekende voorwaarde blokkeert afzonderlijk.
{
  const gevallen=[
    ["tab1","Stap 1 en 2 ontbreekt",t=>{t.state.context.residentie=""}],
    ["locatie","locatie niet bevestigd",t=>{t.state.context.confirmedAddress="ander adres"}],
    ["tab2","Stap 3 niet bevestigd",t=>{t.state.project.confirmed="no"}],
    ["tab3","Stap 4 niet bevestigd",t=>{t.state.financials.confirmed="no"}],
    ["omzet","omzetbron niet bevestigd",t=>{t.state.tax.omzetBron=""}]
  ];
  for(const [code,naam,breek] of gevallen){
    const {t,el}=boot();volledig(t);t.renderAll();
    ok(t.fiscalGate().ok,naam+": uitgangspunt is open");
    breek(t);t.renderAll();
    ok(codes(t).includes(code),naam+": reden "+code);
    ok(t.socialCompute().amount===null,naam+": sociale lasten niet vastgesteld");
    ok(t.lmpCheck()===null,naam+": LMP-toets niet vastgesteld");
    has(el("taxResult").innerHTML,"Niet vastgesteld",naam+": Stap 6");
    has(strip(sec(el("report").innerHTML,"reportKPIs")),"Belastbare basis (gekozen)Niet vastgesteld",naam+": rapport");
    hasNot(strip(sec(el("report").innerHTML,"reportTax")),"€ 7.300",naam+": geen basis in rapport");
    has(el("dashNote").textContent,"Niet vastgesteld",naam+": dashboard");
  }
  // Omzet manual zonder bevestiging via marketing: ook zonder omzet kan het niet.
  const {t}=boot();
  ok(!t.fiscalGate().ok&&t.fiscalGate().reasons.length>=5,"lege sessie: alle voorwaarden ontbreken");
}

// 4. Micro-toegang: onzeker blokkeert bij gekozen of geadviseerd micro; expliciet réel niet; niet toegestaan geeft réel van rechtswege.
{
  for(const regime of ["micro","advise"]){
    const {t,el}=boot();volledig(t,{regime,omzetVorig:null,omzetVorig2:null});t.renderAll();
    ok(t.taxCompute().microAccess.uncertain,regime+": toegang onzeker");
    ok(codes(t).join()==="micro",regime+": enige reden is micro-toegang");
    ok(t.socialCompute().amount===null,regime+": sociale lasten niet vastgesteld");
    has(strip(el("taxResult").innerHTML),"Niet vastgesteld: micro-toegang niet bepaald",regime+": melding in Stap 6");
    has(strip(el("taxResult").innerHTML),"Indicatief scenario régime réel (geen fiscaal resultaat)",regime+": réel heet indicatief scenario");
    has(el("taxResult").innerHTML,'<b>Niet vastgesteld</b></td></tr>',regime+": belastbare basis Niet vastgesteld");
    has(strip(sec(el("report").innerHTML,"reportKPIs")),"Belastbare basis (gekozen)Niet vastgesteld",regime+": rapport");
    hasNot(strip(sec(el("report").innerHTML,"reportTax")),"€ 12.140",regime+": réel-bedrag niet als fiscaal resultaat in rapport");
  }
  // Expliciet régime réel: geen micro-toegang nodig. Basis 14.600 - (1.000 + 1.460) = 12.140; sociaal 18,6% = 2.258,04.
  {const {t,el}=boot();volledig(t,{regime:"reel",omzetVorig:null,omzetVorig2:null});t.renderAll();
    ok(t.fiscalGate().ok,"expliciet réel: poort open");
    near(t.taxCompute().chosenBase,12140,"réel-basis 12.140");
    near(t.socialCompute().amount,2258.04,"sociale lasten over réel");
    has(strip(sec(el("report").innerHTML,"reportKPIs")),"€ 12.140","rapport toont de réel-basis");}
  // Micro niet toegestaan (beide jaren boven de grens van 83.600): régime réel van rechtswege, bedrag blijft zichtbaar.
  {const {t}=boot();volledig(t,{regime:"micro",omzetVorig:90000,omzetVorig2:90000});
    ok(!t.taxCompute().microAllowed&&t.taxCompute().chosen==="reel","micro niet toegestaan: réel van rechtswege");
    ok(t.fiscalGate().ok,"micro niet toegestaan (zeker): geen blokkade, réel geldt");}
}
}finally{globalThis.Date=RealDate}

console.log(`GîteKompas V7: ${n} controles geslaagd.`);
