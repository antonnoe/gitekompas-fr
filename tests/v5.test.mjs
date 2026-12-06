// Regressietests V5: startjaar-proratie (alleen bij veld 'start'), kosten en leninglast naar rato, rapportbanner, btw bij chambres d'hôtes, compliance, teksten.
// Draaien: node tests/v5.test.mjs (geen netwerk, geen afhankelijkheden). Verwachtingen zijn met de hand berekend.
import fs from "node:fs";
const html=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
const config=fs.readFileSync(new URL("../peil-config.js",import.meta.url),"utf8");
const script=html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]));
const init='  load();\n  setTab("t1");\n  renderAll();';
if(!script.includes(init))throw Error("test hook missing");
const expose=script.replace(init,init+'\n  window.test={state,renderAll,marketingCompute,revenueCompute,cashflowCompute,taxCompute,socialCompute,qualityScore,hasTab1,startjaarConflict,startjaarHint,proratieDagen,proratieTekst,breakEvenCompute,sumOpex};');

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
const near=(a,b,m,tol=0.01)=>ok(Math.abs(a-b)<=tol,m+" (kreeg "+a+", verwacht "+b+")");
const has=(s,x,m)=>ok(String(s).includes(x),m+" (mist: "+x+")");
const strip=s=>String(s).replace(/<[^>]*>/g,"");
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

// Basis voor de startjaarscenario's: startmaand juli van het volgende kalenderjaar (juli t/m december = 31+31+30+31+30+31 = 184 dagen),
// prijs 100, bezetting realistisch 30%, commissie 15%, geen eigen gebruik; kosten 6.000; lening 100.000 tegen 0% over 10 jaar (10.000 per jaar).
const scenario=(startjaar,start=`${cur+1}-07`)=>{
  const b=boot({});const t=b.t;
  volledig(t);
  Object.assign(t.state.context,{start});
  Object.assign(t.state.financials,{opexEnergie:6000,finLening:100000,finRente:0,finJaren:10});
  Object.assign(t.state.marketing,{occMid:30,feeAirbnb:15,cleaningPerStay:0});
  Object.assign(t.state.tax,{startjaar,omzetBron:"mid",regime:"reel"});
  return b;
};

// 1. Startjaar (P1): 2027-07 (volgend jaar) met veld 'start' geeft 184 dagen; de proratie hangt niet aan MICRO_JAAR.
{
  const {t}=scenario("start");
  ok(t.marketingCompute().availableDays===184,"start volgend jaar met 'start': 184 exploitatiedagen");
  ok(t.proratieDagen()===184,"proratiedagen 184");
  ok(t.revenueCompute().gross===5500,"184 x 30% = 55,2 -> 55 nachten x 100 = 5.500");
  const note=t.taxCompute().microAccess.note;
  has(note,"184 van 365 dagen","melding noemt het juiste aantal dagen");
  ok(!/omgerekend naar een vol jaar/i.test(note),"geen omrekening van een jaarvoorspelling");
  ok(t.startjaarConflict()===null,"geen tegenstrijdigheid: startmaand volgend jaar met 'start'");
  // Bij 'nee' en 'na' geen proratie, ook niet stilzwijgend.
  for(const v of ["nee","na"]){
    const s=scenario(v);
    ok(s.t.marketingCompute().availableDays===365,`startjaar ${v}: 365 dagen`);
    ok(s.t.proratieDagen()===null&&s.t.proratieTekst()==="","geen proratie bij "+v);
    ok(s.t.revenueCompute().gross===11000,"volledige jaaromzet bij "+v+": 365 x 30% = 109,5 -> 110 nachten x 100 = 11.000");
    near(s.t.cashflowCompute().opex,6000,"kosten volledig bij "+v);
    near(s.t.cashflowCompute().debt,10000,"leninglast volledig bij "+v);
  }
  // Startmaand dit jaar met veld 'nee': geen stille proratie meer.
  const s=scenario("nee",`${cur}-07`);
  ok(s.t.marketingCompute().availableDays===365,"startmaand dit jaar, veld 'nee': geen proratie");
  // Geen startmaand: veld 'start' prorateert niet.
  const z=scenario("start","");
  ok(z.t.proratieDagen()===null&&z.t.marketingCompute().availableDays===365,"zonder startmaand geen proratie");
  // Startmaand januari: 365 dagen, geen proratie.
  const j=scenario("start",`${cur+1}-01`);
  ok(j.t.proratieDagen()===null,"start 1 januari: hele jaar");
}

// 2. Kosten en leninglast naar rato (184/365) in cashflow, belasting, break-even en dashboard.
{
  const {t,el}=scenario("start");
  const f=184/365;
  // Hand: kosten 6.000 x 184/365 = 1.104.000/365 = 3.024,66 (afgerond 3.025); lening 10.000 x 184/365 = 5.041,10.
  near(t.sumOpex(),3024.6575,"kosten startjaar 6.000 x 184/365");
  const c=t.cashflowCompute();
  near(c.opex,3024.6575,"cashflow: kosten naar rato");
  near(c.debt,5041.0959,"cashflow: leninglast naar rato");
  near(c.gross,5500,"cashflow: omzet 5.500");
  near(c.fees,825,"cashflow: commissie 15% van 5.500");
  // 5.500 - 825 - 3.024,6575 - 5.041,0959 = -3.390,7534
  near(c.cash,-3390.7534,"cashflow na kosten en leninglast");
  // Belasting (réel, 0% rente, geen afschrijving): 5.500 - (3.024,6575 + 825) = 1.650,3425.
  const x=t.taxCompute();
  near(x.opex,3849.6575,"belasting: kosten incl. kanaalkosten naar rato");
  near(x.realBaseRaw,1650.3425,"belasting: réel-basis met kosten naar rato");
  // Break-even: vaste kosten 3.024,6575 + 5.041,0959 = 8.065,7534; bijdrage per nacht 100 x 0,85 = 85; 8.065,7534 / 85 = 94,9 -> 95 nachten van 184.
  const be=t.breakEvenCompute();
  ok(be&&be.nights===95,"break-even 95 nachten");
  near(be.occ,100*95/184,"break-even bezetting op 184 beschikbare nachten",0.01);
  // Rente van het eerste leningjaar eveneens naar rato.
  const r=scenario("start");Object.assign(r.t.state.financials,{finRente:6});
  const rn=scenario("nee");Object.assign(rn.t.state.financials,{finRente:6});
  const ratio=r.t.taxCompute().rc.interest/rn.t.taxCompute().rc.interest;
  near(ratio,f,"leningrente naar rato",1e-9);
  // Expliciete tekst bij de uitkomst.
  const tekst="Kosten en leninglast zijn voor het startjaar naar rato van 184 dagen gerekend; pas aan als dat niet klopt";
  has(t.proratieTekst(),tekst,"proratietekst");
  t.renderAll();
  has(el("dashNote").textContent,tekst,"tekst bij dashboard");
  has(el("taxResult").innerHTML,tekst,"tekst bij Stap 6");
  has(sec(el("report").innerHTML,"reportCashflow"),tekst,"tekst bij cashflow in het rapport");
  has(sec(el("report").innerHTML,"reportTax"),tekst,"tekst bij belasting in het rapport");
  has(el("opexSummary").innerHTML,"OPEX startjaar (naar rato)","Stap 2 toont de proratie");
  // Dashboardwaarden: kosten 3.024,66 + kanaalkosten 825 = 3.849,66 (3.850); financieringslast 5.041; cashflow -3.391.
  has(el("dashMetrics").innerHTML,"3.850","dashboard: kosten naar rato incl. kanaalkosten");
  has(el("dashMetrics").innerHTML,"5.041","dashboard: leninglast naar rato");
  has(el("dashMetrics").innerHTML,"3.391","dashboard: cashflow naar rato");
  // Zonder proratie geen tekst.
  const g=scenario("nee");g.t.renderAll();
  ok(!g.el("dashNote").textContent.includes("naar rato van"),"geen proratietekst bij 'nee'");
}

// 2b. Hulpregel en tegenstrijdigheden bij het startjaarveld.
{
  const {t,el}=scenario("nee",`${cur}-07`);
  has(t.startjaarHint(),`Je startmaand is ${cur}-07, dus waarschijnlijk: Ja, dit is het startjaar`,"hulpregel: dit jaar");
  has(t.startjaarHint(),"184 dagen","hulpregel noemt de dagen");
  ok(t.startjaarConflict()&&t.state.tax.startjaar==="nee","dit jaar met 'nee': waarschuwing, veld niet gewijzigd");
  t.renderAll();
  has(el("startjaarHint").textContent,"waarschijnlijk: Ja, dit is het startjaar","hulpregel zichtbaar in Stap 2");
  ok(el("startjaarHint").style.display==="block","hulpregel getoond");
  t.state.tax.startjaar="start";ok(t.startjaarConflict()===null,"dit jaar met 'start': geen waarschuwing");
  t.state.context.start=`${cur-1}-03`;has(t.startjaarHint(),"waarschijnlijk: Nee, het jaar na het startjaar","hulpregel: vorig jaar");
  t.state.tax.startjaar="nee";ok(/waarschijnlijk: Nee, het jaar na het startjaar/.test(t.startjaarConflict()),"vorig jaar met 'nee': waarschuwing (suggestie 'na')");
  t.state.tax.startjaar="na";ok(t.startjaarConflict()===null,"vorig jaar met 'na': geen waarschuwing");
  t.state.tax.startjaar="nee";
  t.state.context.start=`${cur-3}-03`;has(t.startjaarHint(),"waarschijnlijk: Nee","hulpregel: ver verleden");
  ok(t.startjaarConflict()===null,"ver verleden met 'nee': geen waarschuwing");
  t.state.tax.startjaar="start";ok(/waarschijnlijk: Nee, dit is een later jaar/.test(t.startjaarConflict()),"ver verleden met 'start': waarschuwing");
  t.state.context.start=`${cur+3}-03`;ok(t.startjaarConflict()===null,"ver in de toekomst met 'start': geen waarschuwing (suggestie 'start')");
  t.state.context.start="";ok(t.startjaarHint()===""&&t.startjaarConflict()===null,"zonder startmaand geen hulpregel of waarschuwing");
}

// 3. Rapportbanner: Voorlopig zolang qualityScore < 100, daarna een neutrale regel.
{
  const a=boot({});a.t.renderAll();
  has(sec(a.el("report").innerHTML,"reportDraft"),"Voorlopig, onbevestigd","lege sessie: Voorlopig, onbevestigd");
  const b=boot({});volledig(b.t);Object.assign(b.t.state.context,{soort:"meuble",classificatie:"geclassificeerd"});b.t.state.hulp.status["context.soort"]="bevestigd";b.t.state.hulp.status["context.classificatie"]="bevestigd";b.t.state.hulp.status["tax.depPct"]="bevestigd";b.t.state.marketing.prijsBron="aanname";b.t.state.marketing.bezettingBron="aanname";b.t.state.hulp.status["marketing.prijsBron"]="aanname";b.t.state.hulp.status["marketing.bezettingBron"]="aanname";b.t.renderAll(); // V18: geen open beslissingen meer
  ok(b.t.qualityScore()===100,"volledige invoer 100 punten");
  ok(!sec(b.el("report").innerHTML,"reportDraft").includes("Voorlopig, onbevestigd"),"bij 100 geen Voorlopig-banner");
  has(strip(sec(b.el("report").innerHTML,"reportDraft")),"Alle invoer bevestigd; de uitkomst blijft indicatief: sociale lasten, inkomstenbelasting en btw zijn niet (volledig) vastgesteld.","neutrale regel bij 100");
  ok(!sec(b.el("report").innerHTML,"reportDraft").includes("alert danger"),"neutrale regel is niet opvallend rood");
}

// 5. Btw: extra waarschuwing ook bij chambres d'hôtes; omzetlabel volgt de btw-keuze; keuze genoemd bij Stap 6.
{
  const m=boot({});Object.assign(m.t.state.context,{activiteit:"meuble_non"});m.t.renderAll();
  ok(!m.el("btwBox").innerHTML.includes("alert danger"),"meublé: geen opvallende btw-waarschuwing bij standaardinvoer");
  const c=boot({});Object.assign(c.t.state.context,{activiteit:"cdh"});c.t.renderAll();
  has(c.el("btwBox").innerHTML,"alert danger","cdh: opvallende btw-waarschuwing in Stap 6");
  has(c.el("btwWarn").innerHTML,"alert danger","cdh: opvallende btw-waarschuwing in Stap 5");
  has(sec(c.el("report").innerHTML,"reportTax"),"alert danger","cdh: opvallende btw-waarschuwing in rapport");
  has(c.el("btwBox").innerHTML,"ontbijt en linnen","cdh: waarschuwing noemt ontbijt en linnen");
  has(c.el("omzetLabel").textContent,"Eigen brutojaaromzet","omzetlabel behoudt de kern");
  has(c.el("omzetLabel").textContent,"excl. btw","omzetlabel: excl. btw");
  has(c.el("btwBox").innerHTML,"prijzen en omzet zijn excl. btw","keuze genoemd bij Stap 6");
  c.t.state.tax.btwBasis="incl";c.t.renderAll();
  has(c.el("omzetLabel").textContent,"incl. btw, zie waarschuwing","omzetlabel: incl. btw, zie waarschuwing");
  has(c.el("btwBox").innerHTML,"prijzen en omzet zijn incl. btw","keuze incl. genoemd bij Stap 6");
}

// 6, 7, 8. Woonstaatregel, compliance met bron en datum, teksten.
{
  const {t,el}=boot({});Object.assign(t.state.context,{residentie:"non",activiteit:"meuble_classe"});t.state.project.zwembad="yes";t.state.project.unitCount=2;t.state.financials.confirmed="yes";t.renderAll();
  has(sec(el("report").innerHTML,"reportTax"),"Woon je niet in Nederland of België, raadpleeg dan het verdrag van jouw woonstaat of een adviseur","woonstaatregel in rapport");
  has(el("taxResult").innerHTML,"Woon je niet in Nederland of België, raadpleeg dan het verdrag van jouw woonstaat of een adviseur","woonstaatregel in Stap 6");
  const rapport=sec(el("report").innerHTML,"reportFin");
  has(rapport,"Nog te financieren (min = financiering boven budget)","nieuw label financieringspost");
  ok(!rapport.includes("Financieringstekort"),"oud label weg");
  has(sec(el("report").innerHTML,"reportKV"),"2 verhuureenheden","meervoud verhuureenheden");
  ok(!sec(el("report").innerHTML,"reportKV").includes("heid/heden"),"geen verhuureenheid/heden meer");
  const one=boot({});one.t.state.project.unitCount=1;one.t.renderAll();has(sec(one.el("report").innerHTML,"reportKV"),"1 verhuureenheid ·","enkelvoud bij één eenheid");
  const comp=(act,pool)=>{const b=boot({});Object.assign(b.t.state.context,{activiteit:act,residentie:"fr"});if(pool)b.t.state.project.zwembad="yes";b.t.renderAll();return strip(sec(b.el("report").innerHTML,"reportComp")).replace(/&amp;/g,"&").replace(/&#39;|&#x27;/g,"'");};
  const cdh=comp("cdh");
  has(cdh,"(art. D324-13 en D324-15 Code du tourisme; Légifrance, geraadpleegd 4 december 2026)","cdh: bron en datum");
  const mt=comp("meuble_classe",true);
  for(const w of ["art. L324-1-1 Code du tourisme; Légifrance, consolidatie 8 juli 2026","Service-Public A18880","vierde kwartaal 2026","art. L324-2-2 Code du tourisme","art. L631-10 CCH","klasse A tot en met E","klasse A tot en met D","Service-Public F1722, 13 februari 2026"])has(mt,w,"meublé: "+w);
  const own=comp("own_home");
  has(own,"art. L324-1-1, IV Code du tourisme","hoofdverblijf: bron");has(own,"120 dagen","hoofdverblijf 120");has(own,"90 dagen","hoofdverblijf 90");
  for(const x of [cdh,mt,own])for(const w of ["CESEDA R814-1 en volgende; Service-Public F33458, gecontroleerd 22 januari 2025","Service-Public F19950, 13 mei 2026","Service-Public F23547, 2 april 2026"])has(x,w,"algemeen: "+w);
  // Elke verplichting (regel met een artikel of Service-Public-verwijzing of 'verplicht') heeft een datum tussen haakjes; geen onderbouwde regels meer.
  ok(!/Registreer de activiteit|Controleer taxe de séjour|Plan CFE/.test(mt),"niet-onderbouwde regels geschrapt");
}

console.log(`GîteKompas V5: ${n} controles geslaagd.`);
