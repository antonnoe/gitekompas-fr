// Regressietests V15 (pakket 3: één invoerplek per beslissing): geen hulpvraag die een veld herhaalt, Gebruik dit zet veld en status,
// de status Nog onbekend van btwBasis is de btw-poort, begeleiding uit verbergt alleen de uitleg, migratie van eerdere hulpantwoorden
// naar een korte notitie bij het veld (veld ongewijzigd). De DOM-kant (precies één bewerkbare plek per beslissing) staat in tests/browser.test.mjs.
// Draaien: node tests/v15.test.mjs (geen netwerk, geen afhankelijkheden). Verwachtingen zijn met de hand bepaald.
import fs from "node:fs";
const html=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
const config=fs.readFileSync(new URL("../peil-config.js",import.meta.url),"utf8");
const script=html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]));
const init='  load();\n  setTab("t1");\n  renderAll();';
if(!script.includes(init))throw Error("test hook missing");
const expose=script.replace(init,init+'\n  window.test={HULP,HULP_BESLUIT,state,renderAll,applyInput,taxCompute,fiscalGate,besluitRegels,hulpHtml,hulpUitkomst,hulpUitkomstHtml,hulpKies,hulpWerk,hulpWis,hulpOpenen,statusVan,hulpZichtbaar};');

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
  return {t:win.test,el:id=>elements.get(id),store};
}
let n=0;const ok=(v,m)=>{n++;if(!v)throw Error("FOUT: "+m)};
const has=(s,x,m)=>ok(String(s).includes(x),m+" (mist: "+x+")");
const hasNot=(s,x,m)=>ok(!String(s).includes(x),m+" (staat er toch in: "+x+")");
const strip=s=>String(s).replace(/<[^>]*>/g,"");
const W0=t=>Object.keys(t.hulpWerk).forEach(k=>delete t.hulpWerk[k]);
const antwoord=(t,id,o)=>{W0(t);Object.entries(o).forEach(([q,v])=>{t.hulpWerk[id+"."+q]=v;});return t.hulpUitkomst(id);};
const volledig=t=>{
  t.applyInput("context","soort","meuble");t.applyInput("context","classificatie","geclassificeerd");
  Object.assign(t.state.context,{residentie:"fr",sociaal:"fr",start:"2024-12",adres:"test",confirmedAddress:"test",commune:"test",insee:"12345"});
  Object.assign(t.state.project,{confirmed:"yes",eigenGebruik:0,unitCount:1});
  Object.assign(t.state.financials,{confirmed:"yes",opexEnergie:1000});
  Object.assign(t.state.marketing,{confirmed:"yes",avgPrice:100,occMid:40,occLow:20,occHigh:60,shareAirbnb:100,shareBooking:0,shareDirect:0,feeAirbnb:10,blockDays:0});
  Object.assign(t.state.tax,{omzetBron:"mid",regime:"micro",omzetVorig:10000,householdScope:"yes",socialMode:"patrimoine",startjaar:"nee",btwBasis:"excl"});
};

try{
zetJaar(2026);

// 1. Hulpvragen die letterlijk hetzelfde vragen als het veld zijn weg; de keuze Dat weet ik nog niet zit in het veld zelf.
{
  const {t}=boot();
  for(const id of ["d2","prijs","bezetting"])ok(!t.HULP[id].vragen.some(v=>v.id==="q1"),"hulp "+id+": vraag q1 (herhaalt het veld) bestaat niet meer");
  ok(!t.HULP.btw.vragen.some(v=>v.id==="q1"),"hulp btw: de vraag over de prijsbasis (herhaalt het veld) bestaat niet meer");
  ok(t.HULP.b.vragen.length===1&&/geldig/.test(t.HULP.b.vragen[0].tekst),"b: alleen de vraag naar de geldigheid van het besluit blijft");
  ok(t.HULP.e.vragen.length===1&&/overige beroepsinkomsten/.test(t.HULP.e.vragen[0].tekst),"e: alleen de vraag naar de overige beroepsinkomsten blijft");
  ok(t.HULP.d2.vragen.length===0&&t.HULP.btw.vragen.every(v=>v.id!=="q1")&&t.HULP.prijs.vragen.length===0&&t.HULP.bezetting.vragen.length===0,"d2, btw, prijs en bezetting: geen vraag die een veld herhaalt");
  ok(/value="onbekend">Dat weet ik nog niet</.test(html.match(/<select id="btwBasis">[\s\S]*?<\/select>/)[0]),"btwBasis kent de keuze Dat weet ik nog niet");
  for(const veld of ["prijsBron","bezettingBron"])ok(new RegExp('<select id="'+veld+'">[\\s\\S]*?Nog onbekend|<select id="'+veld+'">[\\s\\S]*?value=""').test(html),veld+": het veld heeft een lege of onbekend-keuze");
  for(const w of ["HULP_ZAAD","hulpSync","hulpNeemOver","Je hebt dit al ingevuld","Je veld wijkt af van dit antwoord",'data-hulp-act="neem"'])ok(!html.includes(w),"verdwenen uit de pagina: "+w);
  ok(!/Neem over/.test(script.replace(/\/\/[^\n]*/g,"")),"geen knop of tekst Neem over in de code (alleen nog in migratiecommentaar)");
  ok(!html.includes("Zijstap")&&!html.includes("data-hulp-terug"),"geen zijstapkop en geen terugweg meer");
}

// 2. Gebruik dit: de enige schrijfactie; veld en status samen; nooit zonder klik.
{
  const {t}=boot();volledig(t);t.state.context.classificatie="geclassificeerd";t.renderAll();
  let u=antwoord(t,"b",{q1:"verlopen"});
  ok(u.key==="verlopen"&&u.doorgifte[0].pad==="context.classificatie"&&u.doorgifte[0].waarde==="geen","verlopen classement: voorstel Niet geclassificeerd");
  ok(t.state.context.classificatie==="geclassificeerd","antwoord alleen: het veld blijft staan");
  ok(t.hulpKies("b")===true&&t.state.context.classificatie==="geen"&&t.statusVan("context.classificatie")==="aanname","Gebruik dit zet veld en status Aanname (onzeker antwoord)");
  hasNot(t.hulpHtml("b"),'data-hulp-act="gebruik"',"na Gebruik dit: geen knop meer");
  has(strip(t.hulpHtml("b")),"Niet geclassificeerd","het veld bepaalt wat de hulp toont: uitleg bij de gekozen waarde");
  ok(t.hulpHtml("b").indexOf('type="radio"')===-1,"de vraag over de geldigheid hoort alleen bij Geclassificeerd en verdwijnt met de keuze in het veld");
  t.hulpWis("b");ok(Object.keys(t.hulpWerk).filter(k=>k.startsWith("b.")).length===0,"Wis wist alleen de antwoorden");ok(t.state.context.classificatie==="geen","Wis laat het veld staan");
  // Een hulp zonder voorstel schrijft niets.
  ok(t.hulpKies("prijs")===false&&t.hulpKies("bezetting")===false&&t.hulpKies("btw")===false,"hulpen zonder doorgifte: Gebruik dit schrijft niets");
}

// 3. btw-poort steunt op de status Nog onbekend van btwBasis; dezelfde uitkomst als voorheen.
{
  const {t}=boot();volledig(t);
  const codes=()=>t.fiscalGate().reasons.map(r=>r.code);
  ok(t.fiscalGate().ok,"basis: poort open");
  t.state.hulp.status["tax.btwBasis"]="onbekend";
  ok(codes().includes("btwbasis")&&!t.fiscalGate().ok,"Nog onbekend: poort dicht met reden btwbasis");
  ok(!t.taxCompute().gate.ok,"taxCompute volgt de poort");
  t.state.hulp.status["tax.btwBasis"]="aanname";ok(t.fiscalGate().ok,"Aanname excl: poort open (bestaand gedrag)");
  t.state.tax.btwBasis="incl";ok(codes().includes("btw"),"incl: eigen reden btw");
  t.state.hulp.status["tax.btwBasis"]="onbekend";ok(codes().includes("btw")&&codes().includes("btwbasis"),"incl en Nog onbekend: beide redenen");
  t.state.tax.btwBasis="excl";t.state.hulp.status["tax.btwBasis"]="bevestigd";ok(t.fiscalGate().ok,"excl bevestigd: poort open");
  const reg=t.besluitRegels().find(x=>x.id==="btw");ok(reg&&reg.status==="bevestigd","dashboard en dossier: btw bevestigd uit dezelfde bron");
  t.state.hulp.status["tax.btwBasis"]="onbekend";ok(t.besluitRegels().find(x=>x.id==="btw").status==="onbekend","Open beslissingen: btw Nog onbekend");
}

// 4. Begeleiding uit verbergt alleen de uitleg; de velden en de status blijven.
{
  const {t,el}=boot();volledig(t);
  t.state.hulp.status["tax.btwBasis"]="onbekend";t.state.hulp.modus="uit";t.renderAll();
  // De ZFRR-controlelijst is zelf de invoer (pakket 4) en blijft ook bij begeleiding uit staan; alle andere hulpen verdwijnen.
  for(const id of Object.keys(t.HULP))ok(t.HULP[id].invoer?/<details/.test(el(t.HULP[id].mount).innerHTML):!/<details/.test(el(t.HULP[id].mount).innerHTML),"modus uit: "+(t.HULP[id].invoer?"de invoerlijst blijft staan":"geen uitleg")+" in "+id);
  ok(!t.fiscalGate().ok,"modus uit: de poort blijft dicht (de beslissing is niet verdwenen)");
  ok(el("btwBasis").value==="onbekend"&&el("statusBtwBasis").innerHTML.includes("Nog onbekend"),"modus uit: het veld toont Dat weet ik nog niet met label");
  t.state.hulp.modus="auto";t.renderAll();ok(/<details/.test(el("hulp-btw").innerHTML),"modus aan: uitleg terug");
}

// 5. Migratie: schema 3 met eerdere hulpantwoorden. Veld ongewijzigd, korte notitie bij het veld, back-up blijft.
{
  const oud={schema:3,context:{residentie:"fr",sociaal:"fr",soort:"meuble",classificatie:"geclassificeerd",activiteit:"meuble_classe",start:"2024-12"},project:{},financials:{},tax:{btwBasis:"excl"},marketing:{prijsBron:"",bezettingBron:""},
    hulp:{antw:{"b.q1":"aangevraagd","prijs.q1":"platform","btw.q1":"weet_niet","zfrr.z1":"ja","afschr.q1":"ja","c.q1":"nee","c.q2":"nee","c.q3":"nee","c.q4":"nee"},status:{},notitie:{},modus:"auto"}};
  const raw=JSON.stringify(oud);
  const {t,store}=boot(raw);
  ok(t.state.context.classificatie==="geclassificeerd"&&t.state.marketing.prijsBron==="","velden ongewijzigd door de migratie");
  ok(store.gitekompas_v1_schema3===raw,"kopie gitekompas_v1_schema3 blijft bestaan");
  ok(Object.hasOwn(t.state.hulp.eerder,"context.classificatie")&&/Voorgenomen/.test(t.state.hulp.eerder["context.classificatie"]),"b: afwijkend resultaat wordt een korte notitie bij het veld");
  ok(/platform/i.test(t.state.hulp.eerder["marketing.prijsBron"]||""),"prijs: notitie bij de bron");
  ok(/niet-resident/i.test(t.state.hulp.eerder["context.residentie"]||""),"c: notitie bij de residentie");
  ok(t.state.hulp.status["tax.btwBasis"]==="onbekend","btw.q1 weet_niet wordt de status Nog onbekend van het veld");
  ok(t.fiscalGate().reasons.some(r=>r.code==="btwbasis"),"en de poort is dicht met reden btwbasis (zelfde uitkomst als bij de oude hulpvraag Weet ik niet)");
  ok(t.state.hulp.antw["zfrr.z1"]==="ja"&&t.state.hulp.antw["afschr.q1"]==="ja","antwoorden van de controlelijsten blijven ongemoeid (pakket 4)");
  ok(t.state.hulp.antw["b.q1"]===undefined&&t.state.hulp.antw["prijs.q1"]===undefined&&t.state.hulp.antw["c.q1"]===undefined,"antwoorden van keuzehulpen bij één veld worden niet meer bewaard");
  t.renderAll();
  const h=t.hulpHtml("b");has(h,"Eerdere keuzehulp","notitie zichtbaar bij het veld");has(h,"Je veld is niet gewijzigd","de notitie zegt dat het veld niet is gewijzigd");
  const rij=JSON.stringify(t.besluitRegels());has(rij,"Eerdere keuzehulp","de notitie staat ook in Beslissingen en status");
  // De notitie verdwijnt zodra je het veld zelf wijzigt.
  t.applyInput("context","classificatie","voorgenomen");ok(!Object.hasOwn(t.state.hulp.eerder,"context.classificatie"),"veld zelf wijzigen wist de notitie");
  // Een tweede keer laden herhaalt de migratie niet (geen antwoorden meer).
  const {t:t2}=boot(JSON.stringify({schema:4,context:oud.context,project:{},financials:{},tax:oud.tax,marketing:{},hulp:{antw:{},status:{},notitie:{},modus:"auto"}}));
  ok(Object.keys(t2.state.hulp.eerder).length===0,"schema 4 zonder antwoorden: geen notities");
}

// 6. Geen nieuwe rekenregels: antwoorden, Gebruik dit en notities veranderen de bedragen niet los van het veld.
{
  const {t}=boot();volledig(t);
  const som=()=>JSON.stringify([t.taxCompute().chosenBase,t.taxCompute().chosen]);
  const voor=som();
  antwoord(t,"b",{q1:"geldig"});antwoord(t,"c",{q1:"ja"});antwoord(t,"e",{});t.renderAll();
  ok(som()===voor,"antwoorden in het geheugen veranderen geen bedrag");
}

console.log("GîteKompas V15: "+n+" controles geslaagd.");
}finally{globalThis.Date=RealDate;}
