// Regressietest voor de stappenstructuur (pakket 1 en verder): bedragen blijven byte-identiek aan de momentopname bij HEAD 38ea2a0.
// Draaien: node tests/stappen.test.mjs (geen netwerk, geen afhankelijkheden).
// De momentopname (tests/fixtures/bedragen-38ea2a0.json) is gemaakt met `node tests/stappen.test.mjs --schrijf` op commit 38ea2a0 en wordt daarna nooit meer herschreven:
// van elke uitkomst staat een sha256 van de volledige JSON (byte-identiek) naast een leesbare kern; elke uitkomst van taxCompute, socialCompute, marketingCompute, cashflowCompute, revenueCompute, fiscalGate, regimeVergelijking en de statussen van besluitRegels
// voor 200 gegenereerde, volledig bevestigde profielen (vaste seed, klok 2026) moet exact gelijk blijven.
import fs from "node:fs";
import crypto from "node:crypto";
const html=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
const config=fs.readFileSync(new URL("../peil-config.js",import.meta.url),"utf8");
const script=html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]));
const init='  load();\n  setTab("t1");\n  renderAll();';
if(!script.includes(init))throw Error("test hook missing");
const FIXTURE=new URL("./fixtures/bedragen-38ea2a0.json",import.meta.url);
const SCHRIJF=process.argv.includes("--schrijf");
// De stapfuncties bestaan pas vanaf pakket 1; in de momentopname-stand (38ea2a0) worden ze genegeerd.
const STAPNAMEN=["STAPPEN","VELD_STAP","HULP_STAP","stapStatus","toonStap","TAB_NAAR_STAP","stapVanHash","setTab","stapBevestig","stapBevestigd","stapKlaar","stapMelding","stapSamenHtml","renderStapKaders"];
const expose=script.replace(init,init+'\n  window.test={state,renderAll,applyInput,taxCompute,socialCompute,marketingCompute,cashflowCompute,revenueCompute,fiscalGate,regimeVergelijking,besluitRegels};\n'+STAPNAMEN.map(x=>'  try{window.test.'+x+'='+x+';}catch(e){}').join("\n"));

const RealDate=Date;
const zetJaar=y=>{globalThis.Date=class extends RealDate{constructor(...a){a.length?super(...a):super(RealDate.UTC(y,5,1))}static now(){return RealDate.UTC(y,5,1)}}};
function boot(stored){
  const win={};new Function("window",config)(win);
  const elements=new Map();
  const make=()=>({value:"",innerHTML:"",textContent:"",hidden:false,style:{},classList:{add(){},remove(){}},addEventListener(){},setAttribute(){},appendChild(){}});
  const doc={getElementById:id=>{if(!ids.has(id))throw Error("DOM id missing "+id);if(!elements.has(id))elements.set(id,make());return elements.get(id)},querySelectorAll:()=>[],createElement:()=>make()};
  const store={};if(stored!==undefined)store.gitekompas_v1=typeof stored==="string"?stored:JSON.stringify(stored);
  const ls={getItem:k=>Object.hasOwn(store,k)?store[k]:null,setItem(k,v){store[k]=v},removeItem(k){delete store[k]}};
  new Function("window","document","localStorage",expose)(win,doc,ls);
  return {t:win.test,el:id=>elements.get(id),store,win};
}

// Vaste pseudowillekeur (mulberry32) zodat de profielen altijd gelijk zijn.
function rng(seed){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};}
const AANTAL=200, SEED=380;
function profielen(){
  const r=rng(SEED),kies=a=>a[Math.floor(r()*a.length)],int=(a,b)=>a+Math.floor(r()*(b-a+1));
  const lijst=[];
  for(let i=0;i<AANTAL;i++){
    const soort=kies(["meuble","meuble","cdh","own_home"]);
    const p={
      soort,klas:soort==="meuble"?kies(["geclassificeerd","geclassificeerd","voorgenomen","geen","nog_niet"]):"",
      residentie:kies(["fr","fr","fr","non","non","non","non","fr","fr","unknown"]),sociaal:kies(["fr","fr","eea","unknown"]),
      start:kies(["2024-12","2025-03","2026-01","2026-04","2026-09","2023-06","2024-12","2026-01","2025-03","2027-02"]),
      groep8:kies(["no","no","yes"]),
      unitCount:int(1,5),pax:int(2,12),kamers:int(1,6),badkamers:int(1,4),jaarrond:kies(["seasonal","mixed","yearround"]),eigenGebruik:kies([0,0,10,25,50,80]),
      zwembad:kies(["no","yes"]),
      purchase:kies([0,0,150000,320000]),purchaseCosts:kies([0,12000,25000]),reserve:kies([0,5000,15000]),
      capexRenov:kies([0,20000,60000]),capexMeubilair:kies([0,8000,20000]),capexApp:kies([0,3000,9000]),capexZwembad:kies([0,0,25000]),
      opex:["opexEnergie","opexInternet","opexVerz","opexSchoon","opexOnderhoud","opexAdmin","opexCFE","opexOverig"].map(k=>[k,kies([0,0,300,900,2400]),kies(["totaal","totaal","per_eenheid"]),kies(["ingevuld","nul","nvt","onbekend"])]),
      finEigen:kies([0,40000,100000]),finLening:kies([0,0,120000,250000]),finRente:kies([0,2.5,3.5,4.2]),finJaren:kies([10,15,20,25]),
      omzetBron:kies(["mid","low","high","manual","manual"]),omzet:kies([4000,9000,20000,38000,60000,95000,120000]),kanaalKosten:kies([0,500,2500]),
      omzetVorig:kies([null,0,5000,20000,40000,90000,150000]),omzetVorig2:kies([null,0,10000,60000]),
      regime:kies(["advise","micro","reel"]),status:kies(["lmnp","lmnp","lmp"]),startjaar:"auto",
      householdScope:kies(["yes","yes","no"]),otherIncome:kies([null,0,15000,60000]),socialMode:kies(["patrimoine","micro","other",""]),
      zfrrOk:kies(["no","no","yes"]),zfrrVoorwaarden:kies(["yes","no","unknown"]),zfrrDiensten:kies(["yes","no"]),zfrrYear:kies([1,6,7,8,9]),
      depPct:kies([0,0,2,4]),worldIncome:kies([0,25000,80000]),huurwaardeNacht:kies([null,60,150]),btwBasis:kies(["excl","excl","excl","excl","excl","excl","excl","incl"]),
      avgPrice:kies([60,95,120,180,260]),cleaningPerStay:kies([0,40,90]),
      occ:kies([[20,35,50],[25,40,55],[30,50,70],[10,20,30]]),avgStayNights:kies([2,4,5,7]),blockDays:kies([0,0,20,60]),
      sh:kies([[40,40,20],[100,0,0],[0,0,100],[30,50,20],[34,33,33]]),fees:[kies([12,15,18]),kies([14,15,17]),kies([0,2,3])],
      bevestigd:kies(["bevestigd","aanname","onbekend"]),adres:kies([true,true,true,true,true,true,true,true,true,false])
    };
    // Startjaar volgt de startmaand (klok 2026), behalve bij ongeveer één op de zeven profielen (bewust tegenstrijdig).
    const jr=Number(p.start.slice(0,4));
    p.startjaar=r()<0.15?kies(["nee","start","na"]):(jr===2026?"start":jr===2025?"na":"nee");
    // v23 (ZFRR): het soort zone volgt de index (geen extra willekeur, dus dezelfde profielen als in de momentopname); de momentopname kent het veld niet.
    p.zone=["","frr","frr_plus"][i%3];
    lijst.push(p);
  }
  return lijst;
}
// V22 (waarheidsgetrouwe statussen): een kostenpost zonder eigen keuze blijft ook na bevestiging Dat weet ik nog niet (voorheen werd hij stil Werkelijk nul), en Exploitatiedagen is een afgeleide waarde (geen Door gebruiker bevestigd meer).
// Dat verandert alleen labels, de onvolledig-melding en de besluitregels, nooit een bedrag. Daarom draait deze test twee keer: OUD_GEDRAG=true zet dezelfde situatie in de oude betekenis neer (een post met status ingevuld maar zonder bedrag is een eigen keuze Werkelijk nul; dagen telt als bevestigd)
// en moet dan byte-identiek aan de ongewijzigde momentopname zijn; in de nieuwe betekenis moeten alle bedragen en de fiscale poort byte-identiek zijn aan de oude betekenis (tax, social, marketing, cashflow, revenue en gate).
let OUD_GEDRAG=false;
function pas(t,p){
  t.applyInput("context","soort",p.soort);if(p.soort==="meuble")t.applyInput("context","classificatie",p.klas);
  const s=t.state;
  Object.assign(s.context,{residentie:p.residentie,sociaal:p.sociaal,start:p.start,groep8:p.groep8,adres:"test",commune:"test",insee:"12345",confirmedAddress:p.adres?"test":""});
  Object.assign(s.project,{confirmed:"yes",unitCount:p.unitCount,pax:p.pax,kamers:p.kamers,badkamers:p.badkamers,jaarrond:p.jaarrond,eigenGebruik:p.eigenGebruik,zwembad:p.zwembad});
  Object.assign(s.financials,{confirmed:"yes",purchase:p.purchase,purchaseCosts:p.purchaseCosts,reserve:p.reserve,capexRenov:p.capexRenov,capexMeubilair:p.capexMeubilair,capexApp:p.capexApp,capexZwembad:p.capexZwembad,finEigen:p.finEigen,finLening:p.finLening,finRente:p.finRente,finJaren:p.finJaren});
  p.opex.forEach(([k,v,b,st])=>{s.financials[k]=v;s.financials.opexBasis[k]=b;s.financials.opexStatus[k]=v>0?"ingevuld":(OUD_GEDRAG&&st==="ingevuld"?"nul":st);});
  Object.assign(s.marketing,{confirmed:"yes",avgPrice:p.avgPrice,cleaningPerStay:p.cleaningPerStay,occLow:p.occ[0],occMid:p.occ[1],occHigh:p.occ[2],avgStayNights:p.avgStayNights,blockDays:p.blockDays,shareAirbnb:p.sh[0],shareBooking:p.sh[1],shareDirect:p.sh[2],feeAirbnb:p.fees[0],feeBooking:p.fees[1],feeDirect:p.fees[2]});
  Object.assign(s.tax,{omzetBron:p.omzetBron,omzet:p.omzet,kanaalKosten:p.kanaalKosten,omzetVorig:p.omzetVorig,omzetVorig2:p.omzetVorig2,regime:p.regime,status:p.status,startjaar:p.startjaar,householdScope:p.householdScope,otherIncome:p.otherIncome,socialMode:p.socialMode,
    zfrrOk:p.zfrrOk,zfrrZone:p.zone,zfrrVoorwaarden:p.zfrrVoorwaarden,zfrrConfirmedV2:p.zfrrVoorwaarden==="yes",zfrrDiensten:p.zfrrDiensten,zfrrYear:p.zfrrYear,depPct:p.depPct,worldIncome:p.worldIncome,huurwaardeNacht:p.huurwaardeNacht,btwBasis:p.btwBasis});
  // Pakket 3: de status Nog onbekend van btwBasis sluit nu de poort (het veld en de status zijn één keuze). De fixture bevat profielen met onbekend en een open poort; die krijgen hier Aanname (zelfde open poort), en de besluitregel wordt in uitkomst() terug genormaliseerd.
  s.hulp.status["tax.btwBasis"]=p.bevestigd==="onbekend"?"aanname":p.bevestigd;
  t.__btwOnbekend=p.bevestigd==="onbekend";
  t.renderAll();
}
function uitkomst(t){
  const g=t.fiscalGate();
  return {
    tax:t.taxCompute(),social:t.socialCompute(),marketing:t.marketingCompute(),cashflow:t.cashflowCompute(),revenue:t.revenueCompute(),
    gate:{ok:g.ok,codes:g.reasons.map(x=>x.code)},regime:t.regimeVergelijking(),
    besluit:t.besluitRegels().map(r=>r.id+"="+(r.id==="btw"&&t.__btwOnbekend&&r.status==="aanname"?"onbekend":(r.id==="dagen"&&OUD_GEDRAG?"bevestigd":r.status)))
  };
}
const sha=x=>crypto.createHash("sha256").update(x).digest("hex");
// Sinds pakket 2 verwijzen zichtbare meldingen naar "stap N" in plaats van "Tab N" (mechanische ronde, alleen tekst). De momentopname bij 38ea2a0 bevat de oude zinnen:
// vóór het hashen gaan precies deze zinnen terug naar hun oude vorm, zodat elk bedrag, elke code en elke status byte-identiek blijft aan de momentopname. Er komt geen ander verschil door.
const TEKST_TERUG=[
  ["los dit op in stap 2","los dit op in Tab 4"],
  ["nog niet besloten (stap 2)","nog niet besloten (Tab 1)"],
  ["niet vastgesteld (stap 1)","niet vastgesteld (Tab 1)"],
  ["De kosten zijn je eigen invoer (stap 4).","De kosten zijn je eigen invoer (Tab 3 en Tab 4)."],
  ["Afschrijving is niet ingevuld (stap 4)","Afschrijving is niet ingevuld (Tab 4)"],
  ["profiel (stap 1 en 2) is niet afgerond","profiel (Tab 1) is niet afgerond"],
  ["project (stap 3) is niet bevestigd","project (Tab 2) is niet bevestigd"],
  ["financiering (stap 4) zijn niet bevestigd","financiering (Tab 3) zijn niet bevestigd"],
  ["omzetbron is niet bevestigd (stap 5)","omzetbron is niet bevestigd (Tab 4)"]
];
const terug=x=>TEKST_TERUG.reduce((t,[nieuw,oud])=>t.split(nieuw).join(oud),x);
function vingerafdruk(i,t){
  const u=uitkomst(t),tx=u.tax;
  const hash={};Object.keys(u).forEach(k=>{hash[k]=sha(terug(JSON.stringify(u[k])));});
  return {n:i,kern:{omzet:tx.omzet,microBase:tx.microBase,realBase:tx.realBase,chosen:tx.chosen,chosenBase:tx.chosenBase,social:u.social.amount===undefined?null:u.social.amount,cash:u.cashflow.cash,poort:u.gate.codes.join("+")||"open"},hash};
}
function momentopname(){
  zetJaar(2026);
  try{
    const uit=[];
    for(const [i,p] of profielen().entries()){
      const {t}=boot();pas(t,p);
      uit.push(JSON.stringify(vingerafdruk(i,t)));
    }
    return uit;
  }finally{globalThis.Date=RealDate;}
}

if(SCHRIJF){
  const regels=momentopname();
  fs.writeFileSync(FIXTURE,'{"basis":"38ea2a0","seed":'+SEED+',"aantal":'+AANTAL+',"profielen":[\n'+regels.join(",\n")+'\n]}\n');
  console.log("Momentopname geschreven: "+regels.length+" profielen.");
  process.exit(0);
}

let n=0;const ok=(v,m)=>{n++;if(!v)throw Error("FOUT: "+m)};
try{
// 1. Bedragen byte-identiek aan de momentopname bij 38ea2a0.
{
  const fx=JSON.parse(fs.readFileSync(FIXTURE,"utf8"));
  ok(fx.basis==="38ea2a0"&&fx.seed===SEED&&fx.aantal===AANTAL&&fx.profielen.length===AANTAL&&AANTAL>=150,"momentopname hoort bij 38ea2a0 en heeft minstens 150 profielen");
  OUD_GEDRAG=true;
  const nu=momentopname();
  OUD_GEDRAG=false;
  const ruw=fs.readFileSync(FIXTURE,"utf8").split("\n").filter(x=>x.startsWith('{"n":')).map(x=>x.replace(/,$/,""));
  ok(ruw.length===AANTAL,"momentopname: één profiel per regel");
  const PROFIELEN=profielen();
  let gelijk=0, indicatiefProfielen=0, startSociaalProfielen=0, startRegimeProfielen=0, frrMicroProfielen=0, frrPeriodeProfielen=0;
  nu.forEach((s,i)=>{
    if(s!==ruw[i]){
      const a=JSON.parse(s),b=JSON.parse(ruw[i]),sl=Object.keys(a.hash).filter(k=>a.hash[k]!==b.hash[k]);
      // Enige toegestane afwijking (taak 1A, indicatief rekenen): een prognosejaar na het parameterjaar sluit de fiscale poort niet meer (reden "jaar" vervalt, de uitkomst is indicatief).
      // Dan zijn alle bedragen (kern, omzet, cashflow, marketing) gelijk; alleen poort, gate, regimevergelijking, besluitregels en de redentekst verschillen. De fixture zelf is niet aangepast.
      const oudPoort=b.kern.poort==="open"?[]:b.kern.poort.split("+"), nieuwPoort=a.kern.poort==="open"?[]:a.kern.poort.split("+");
      const alleenJaar=oudPoort.includes("jaar")&&nieuwPoort.join("+")===oudPoort.filter(x=>x!=="jaar").join("+");
      // Tweede toegestane afwijking (v23, besluit 6 december 2026, sociale heffingen in het startjaar): in het startjaar was socialCompute() altijd Niet vastgesteld (kern.social null);
      // nu volgt het dezelfde regels als buiten het startjaar (stelsel eea 7,5 procent, fr 18,6 procent over de belastbare basis, of cotisations micro-social over de omzet) als aanname. Alleen social (en de regimevergelijking die het bedrag toont, en de besluitregels) mogen anders zijn;
      // belastbare basis, omzet, cashflow, marketing en poort zijn gelijk, en het nieuwe bedrag is exact basis maal tarief. De fixture zelf is niet aangepast.
      // Derde toegestane afwijking (v23, besluit 6 december 2026, ZFRR volgens Peil p.fr.gite.zfrr_voorwaarden): het soort zone is nieuw (de momentopname kent het niet). Alleen profielen in FRR+ mogen anders uitvallen:
      // (a) bij micro-BIC geldt de vrijstelling ook (micro-grondslag min het vrijgestelde deel: microBase wordt kleiner), (b) een start van 1 juli tot en met 31 december 2024 in een FRR+-zone valt onder de FRR-regels (art. 44 quindecies A, III CGI): vrijstelling alleen in réel, dus réel ongewijzigd en micro zonder vrijstelling; een start vóór 1 juli 2024 geeft nog steeds geen vrijstelling (andere melding, ZRR). Dat geeft dus nooit een afwijking van de momentopname (teller 0).
      // Omzet, cashflow, marketing en poort blijven gelijk; het gekozen regime verandert alleen bij "Laat tool adviseren". Profielen in FRR of zonder zone blijven byte-gelijk.
      const frr=PROFIELEN[i].zone==="frr_plus"&&(a.kern.microBase!==b.kern.microBase||a.kern.realBase!==b.kern.realBase||a.kern.chosenBase!==b.kern.chosenBase)
        &&a.kern.microBase<=b.kern.microBase&&a.kern.realBase>=b.kern.realBase&&(a.kern.chosen===b.kern.chosen||PROFIELEN[i].regime==="advise");
      // Tweede toegestane afwijking (v23, besluit 6 december 2026, sociale heffingen in het startjaar): in het startjaar was socialCompute() altijd Niet vastgesteld (kern.social null);
      // nu volgt het dezelfde regels als buiten het startjaar (stelsel eea 7,5 procent, fr 18,6 procent over de belastbare basis, of cotisations micro-social over de omzet) als aanname. Alleen social (en de regimevergelijking die het bedrag toont, en de besluitregels) mogen anders zijn;
      // belastbare basis, omzet, cashflow, marketing en poort zijn gelijk, en het nieuwe bedrag is exact basis maal tarief. De fixture zelf is niet aangepast.
      const socNu=a.kern.social!==b.kern.social;
      const toegestaan=["social","regime","besluit"].concat(frr?["tax"]:[]);
      const sociaalOk=!socNu||frr||(b.kern.social===null&&a.kern.social!==null&&[a.kern.chosenBase*0.075,a.kern.chosenBase*0.186,a.kern.omzet*0.06,a.kern.omzet*0.212].some(v=>Math.abs(a.kern.social-v)<1e-9));
      const startSociaal=(PROFIELEN[i].startjaar==="start"||frr)&&sl.every(k=>toegestaan.includes(k)||(alleenJaar&&k==="gate"))&&sociaalOk;
      const vrij=k=>(startSociaal&&k==="social")||(frr&&["microBase","realBase","chosenBase","chosen"].includes(k));
      const kernGelijk=Object.keys(b.kern).filter(k=>k!=="poort"&&!vrij(k)).every(k=>a.kern[k]===b.kern[k]);
      const bedragenGelijk=["marketing","cashflow","revenue"].every(k=>a.hash[k]===b.hash[k])&&(alleenJaar||frr||a.hash.tax===b.hash.tax);
      if(startSociaal&&kernGelijk&&bedragenGelijk&&(alleenJaar||a.kern.poort===b.kern.poort)){ if(frr){ if(a.kern.microBase<b.kern.microBase)frrMicroProfielen++; if(a.kern.realBase>b.kern.realBase)frrPeriodeProfielen++; } else if(socNu)startSociaalProfielen++; else startRegimeProfielen++; if(alleenJaar)indicatiefProfielen++; gelijk++; return; }
      if(alleenJaar&&kernGelijk&&bedragenGelijk){ indicatiefProfielen++; gelijk++; return; }
      throw Error("FOUT: profiel "+i+" wijkt af in "+sl.join(", "));
    }
    gelijk++;
  });
  ok(gelijk===AANTAL,"alle profielen gelijk in bedragen");
  ok(startSociaalProfielen===2&&startRegimeProfielen===23&&frrMicroProfielen===2&&frrPeriodeProfielen===0,"v23: 2 profielen krijgen in het startjaar een sociale aanname (was Niet vastgesteld; zelfde regels als buiten het startjaar) en bij 23 profielen verandert alleen de regimevergelijking (het andere regime krijgt een bedrag); verder krijgen 2 profielen in FRR+ met micro-BIC de ZFRR-vrijstelling (v23) en 0 profielen veranderen door de begindatums (FRR+-zone met start in 2024 volgt de FRR-regels); kreeg "+startSociaalProfielen+", "+startRegimeProfielen+", "+frrMicroProfielen+" en "+frrPeriodeProfielen);
  ok(indicatiefProfielen===5,"vijf profielen met start in 2027 zijn indicatief geworden (alleen de poortreden jaar vervalt, bedragen gelijk), kreeg "+indicatiefProfielen);
  // Nieuwe betekenis (V22): alle bedragen en de fiscale poort zijn byte-identiek aan de oude betekenis; alleen regimevergelijking (onvolledig-tekst) en besluitregels (kosten, dagen) mogen anders zijn.
  const nieuw=momentopname();
  let alleenLabels=0;
  nieuw.forEach((s,i)=>{
    const a=JSON.parse(s),b=JSON.parse(nu[i]);
    ["tax","social","marketing","cashflow","revenue","gate"].forEach(k=>ok(a.hash[k]===b.hash[k],"V22: profiel "+i+": "+k+" ongewijzigd door de statuswijziging"));
    ok(JSON.stringify(a.kern)===JSON.stringify(b.kern),"V22: profiel "+i+": kern ongewijzigd");
    if(s!==nu[i]) alleenLabels++;
  });
  ok(alleenLabels>0,"V22: de statuswijziging is zichtbaar in regime of besluit (labels), bedragen niet");
  // Dekking: de profielen bevatten open en dichte poorten en alle drie de activiteiten.
  const poorten=ruw.map(x=>JSON.parse(x).kern.poort);
  ok(poorten.filter(x=>x==="open").length>=20&&poorten.filter(x=>x!=="open").length>=20,"momentopname bevat open en dichte fiscale poorten: "+poorten.filter(x=>x==="open").length+" open");
  ok(new Set(poorten.flatMap(x=>x.split("+"))).size>=5,"momentopname bevat meerdere poortredenen");
}

// 2. De schil: STAPPEN is de enige bron voor secties, veld-ids, hulpen en koppen (pakket 1).
{
  const {t,el}=boot();
  const S=t.STAPPEN;
  ok(Array.isArray(S)&&S.length===8&&S.every((x,i)=>x.nr===i&&x.naam&&(i===0||(x.regel&&x.doel))),"STAPPEN: stap 0 tot en met 7, elk met naam (stap 1 tot 7 ook regel en doel)");
  ok(html.split(/<section id="stap-\d" class="stap"/).length===9,"acht stapsecties in de pagina");
  const sectie=nr=>{const i=html.indexOf('<section id="stap-'+nr+'" class="stap"');const j=nr<7?html.indexOf('<section id="stap-'+(nr+1)+'" class="stap"'):html.indexOf("</main>");return html.slice(i,j)};
  for(const x of S){
    const d=sectie(x.nr);
    ok(new RegExp('<h1 id="stap-'+x.nr+'-kop"[^>]*tabindex="-1"').test(d),"stap "+x.nr+": h1 met focusdoel (tabindex -1)");
    ok(d.includes('aria-labelledby="stap-'+x.nr+'-kop"'),"stap "+x.nr+": sectie benoemd door de h1");
    ok(x.nr===0?!/ hidden$/.test(d.split(">")[0]):/ hidden$/.test(d.split(">")[0]),"stap "+x.nr+": alleen het voorblad staat standaard open");
    for(const q of x.vragen||[]){
      for(const id of q.veldIds)ok(d.includes('id="'+id+'"'),"stap "+x.nr+": veld "+id+" staat in de sectie");
      for(const h of q.hulpen||[]){ok(d.includes('id="hulp-'+h+'"')&&d.includes('id="hulp-'+h+'-uitkomst"'),"stap "+x.nr+": hulp "+h+" met uitkomstvlak staat in de sectie");ok(t.HULP_STAP[h]===x.nr,"HULP_STAP."+h+" volgt STAPPEN");}
    }
    for(const id of x.extra||[])ok(d.includes('id="'+id+'"'),"stap "+x.nr+": extra element "+id);
  }
  // Elk formulierveld hoort bij precies één stap, en staat daar ook.
  const velden=[...html.matchAll(/<(?:input|select|textarea)\b[^>]*\bid="([^"]+)"/g)].map(m=>m[1]).filter(id=>!/^(opexSt|opexBs)-/.test(id)&&id!=="hulpModus");
  for(const id of velden){ok(Object.hasOwn(t.VELD_STAP,id),"VELD_STAP dekt "+id);ok(sectie(t.VELD_STAP[id]).includes('id="'+id+'"'),"veld "+id+" staat in stap "+t.VELD_STAP[id]);}
  // Oude tabs zijn aliassen voor stappen.
  ok(Object.keys(t.TAB_NAAR_STAP).join()==="t1,t2,t3,t4,t5,t6,t7"&&Object.values(t.TAB_NAAR_STAP).every(n=>n>=1&&n<=7),"TAB_NAAR_STAP: t1 tot en met t7 naar een stap van 1 tot 7");
  ok(typeof t.setTab==="function","setTab bestaat nog als alias");
  // Hash: één helper; stap-hash, veld-id, onbekend.
  ok(t.stapVanHash("#stap-0")===0&&t.stapVanHash("#stap-7")===7&&t.stapVanHash("stap-3")===3,"stapVanHash: #stap-N");
  ok(t.stapVanHash("#stap-8")===null&&t.stapVanHash("#onzin")===null&&t.stapVanHash("")===null&&t.stapVanHash(undefined)===null,"stapVanHash: onbekend geeft null");
  ok(t.stapVanHash("#regime")===t.VELD_STAP.regime&&t.stapVanHash("#btwBasis")===5,"stapVanHash: veld-id wijst naar de stap van het veld");
  // Eén statusfunctie voor de navigatie.
  const nav=el("navList").innerHTML;
  ok((nav.match(/data-stap="\d"/g)||[]).length===8&&(nav.match(/aria-current="step"/g)||[]).length===1,"navigatie: acht knoppen, één aria-current=step");
  const k0=t.stapStatus(0);
  ok(k0.k==="huidig"&&k0.ico==="►","stapStatus: het voorblad is de huidige stap bij een lege start");
  ok([1,2,3,4,5,6].every(i=>t.stapStatus(i).k==="nog"&&t.stapStatus(i).ico==="○")&&t.stapStatus(7).k==="nog","stapStatus: lege toestand geeft overal Nog niet begonnen");
}
{
  // Een volledig bevestigd profiel met open poort: elke stap 1 tot en met 6 is klaar of heeft een melding, en stap 7 is compleet.
  const i=profielen().findIndex((p,x)=>{const {t}=boot();pas(t,p);return t.fiscalGate().ok});
  ok(i>=0,"er is een profiel met open poort");
  const {t}=boot();pas(t,profielen()[i]);
  // Sinds pakket 2 telt een stap pas als klaar na Klopt dit: stap 1, 2 en 6 via state.stappen, stap 3 tot en met 5 via de bestaande vlaggen (door pas() gezet).
  [1,2,6].forEach(n=>t.stapBevestig(n));
  const kinds=[1,2,3,4,5,6,7].map(n=>t.stapStatus(n));
  ok(kinds.every(x=>["klaar","open","huidig"].includes(x.k)&&["✓","!","►"].includes(x.ico)),"stapStatus: bevestigd profiel geeft ✓ of ! per stap: "+JSON.stringify(kinds.map(x=>x.k)));
  ok(kinds.slice(0,6).filter(x=>x.k==="klaar").length>=3,"stapStatus: minstens drie stappen klaar bij een bevestigd profiel");
}
console.log("GîteKompas stappen: "+n+" controles geslaagd.");
}finally{globalThis.Date=RealDate;}
