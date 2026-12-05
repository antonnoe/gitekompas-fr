// Regressietests V9 (WP2): keuzehulp C (fiscale residentie), D (sociaal stelsel, Stap 1 en 2) en D2 (sociaal regime, Stap 6); residentie Niet vastgesteld,
// poortreden residentie, doorgifte alleen op klik, nooit een gunstige aanname bij Weet ik niet, EU-regels alleen als tekst met label nog te verifiëren.
// Draaien: node tests/v9.test.mjs (geen netwerk, geen afhankelijkheden). Verwachtingen zijn met de hand berekend.
import fs from "node:fs";
const html=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
const config=fs.readFileSync(new URL("../peil-config.js",import.meta.url),"utf8");
const script=html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]));
const init='  load();\n  setTab("t1");\n  renderAll();';
if(!script.includes(init))throw Error("test hook missing");
const expose=script.replace(init,init+'\n  window.test={HULP_CALC,state,renderAll,applyInput,taxCompute,socialCompute,lmpCheck,fiscalGate,hasTab1,hasTab3,runAs,activiteitUit,statusBadge,statusBadgeCode,statusVan,hulpUitkomst,hulpUitkomstHtml,hulpHtml,hulpAntwoorden,hulpKies,hulpWerk,hulpWis,hulpTekst,hulpCond,classificatieVergelijking,voorgenomenNoot,HULP,HULP_DREMPELS,STATUS,STATUSVELDEN,ENUMS,SCHEMA};');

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
const sec=(h,id)=>{const a=h.indexOf('id="'+id+'"'),b=h.indexOf('<!--/'+id+'-->');if(a<0||b<a)throw Error('sectie ontbreekt: '+id);return h.slice(a,b);};
const near=(a,b,m,tol=0.01)=>ok(typeof a==="number"&&Math.abs(a-b)<=tol,m+" (kreeg "+a+", verwacht "+b+")");
const has=(s,x,m)=>ok(String(s).includes(x),m+" (mist: "+x+")");
const hasNot=(s,x,m)=>ok(!String(s).includes(x),m+" (staat er toch in: "+x+")");
const strip=s=>String(s).replace(/<[^>]*>/g,"").replace(/&amp;/g,"&").replace(/&#39;|&#x27;|&#039;/g,"'").replace(/&rsquo;/g,"'");
const codes=t=>t.fiscalGate().reasons.map(r=>r.code);

// Volledig bevestigd profiel (klok 2026): 365 dagen x 40% = 146 nachten x 100 = 14.600 omzet, kanaalkosten 10%, kosten 1.000.
// Geclassificeerd (abattement 50%): micro-basis 7.300; sociaal 18,6% = 1.357,80; niet-resident: minimumheffing 20% x 7.300 = 1.460 (barème over 7.300 is 0).
const volledig=(t,res="fr")=>{
  t.applyInput("context","soort","meuble");t.applyInput("context","classificatie","geclassificeerd");
  Object.assign(t.state.context,{residentie:res,sociaal:"fr",start:"2024-12",adres:"test",confirmedAddress:"test",commune:"test",insee:"12345"});
  Object.assign(t.state.project,{confirmed:"yes",eigenGebruik:0,unitCount:1});
  Object.assign(t.state.financials,{confirmed:"yes",opexEnergie:1000});
  Object.assign(t.state.marketing,{confirmed:"yes",avgPrice:100,occMid:40,occLow:20,occHigh:60,shareAirbnb:100,shareBooking:0,shareDirect:0,feeAirbnb:10,blockDays:0});
  Object.assign(t.state.tax,{omzetBron:"mid",regime:"micro",omzetVorig:10000,householdScope:"yes",socialMode:"patrimoine",startjaar:"nee",btwBasis:"excl"});
};
const W0=t=>Object.keys(t.hulpWerk).forEach(k=>delete t.hulpWerk[k]);
const antwoord=(t,id,o)=>{W0(t);Object.entries(o).forEach(([q,v])=>{t.hulpWerk[id+"."+q]=v;});return t.hulpUitkomst(id);};
const dg=u=>u.doorgifte.map(d=>d.pad+"="+d.waarde).join(",");

try{
zetJaar(2026);

// 1. Structuur: nieuwe hulpen, mounts, enum, bronnen en tekstregels.
{
  const {t}=boot();
  ok(["a","b","c","d","d2"].every(id=>Object.hasOwn(t.HULP,id)),"hulp a, b, c, d en d2 bestaan in één HULP-register");
  ok(t.HULP.c.mount==="hulp-c"&&t.HULP.d.mount==="hulp-d"&&t.HULP.d2.mount==="hulp-d2","mount-id's");
  ok(t.ENUMS.context.residentie.includes("unknown"),"residentie kent Niet vastgesteld (unknown)");
  ok(t.HULP.c.poort&&t.HULP.c.poort.code==="residentie"&&!t.HULP.d.poort&&!t.HULP.d2.poort,"alleen C heeft een poortreden (data, geen if-keten)");
  for(const id of ["c","d","d2"]){
    const h=t.HULP[id];
    const teksten=[h.titel,h.intro,...(h.buitenRekenmotor||[]),...(h.uitleg||[]).map(x=>x.tekst)];
    h.vragen.forEach(q=>teksten.push(q.tekst,q.waarom,q.controle,q.bron||""));
    Object.values(h.uitkomsten).forEach(u=>teksten.push(u.tekst));
    teksten.forEach(x=>{
      ok(!/\b25\b|procent|\d+\s*%/i.test(x),"hulp "+id+": geen onverifieerd percentage of getal in tekst: "+x.slice(0,50));
      ok(!/zes maanden|\b6 maanden/i.test(x),"hulp "+id+": geen maandengetal (vuistregel alleen als tekst)");
      if(/883\/2004/.test(x)&&!/nog te verifiëren/.test(x))ok(false,"hulp "+id+": EU-verwijzing zonder label nog te verifiëren: "+x.slice(0,60));
    });
    // Alleen D en D2 noemen de EU-regels, en dan altijd met label.
  }
  ok(t.HULP.d.bron.some(b=>/883\/2004/.test(b.t)&&/nog te verifiëren/.test(b.t)),"bron EU-verordening draagt het label nog te verifiëren");
  ok(t.HULP.c.bron.some(b=>/Verdrag Nederland-Frankrijk/.test(b.t)&&/art\. 4/.test(b.t)),"verdragsvoorrang met bron (art. 4)");
  // Geen rekenregel voor de EU-regels: geen functie of getal in HULP_CALC buiten de socialeModus-haak.
  ok(JSON.stringify(Object.keys(t.HULP_CALC).sort())==='["kostenOnvolledig","lmpCode","lmpStatus","microToegang","socialeModus"]',"alleen de whitelisthaken (socialeModus, plus lmp- en regimehaken uit V10); geen EU-rekenregel");
}

// 2. Keuzehulp C: beslisregels (hand: één criterium volstaat; verdragstoets a, b, c).
{
  const {t}=boot();
  const C=o=>antwoord(t,"c",o);
  let u;
  u=C({q1:"nee",q2:"nee",q3:"nee",q4:"nee"});ok(u.key==="non"&&dg(u)==="context.residentie=non"&&u.status==="aanname","geen enkel Frans criterium: niet-resident als aanname");
  u=C({q1:"ja",q3:"nee",q4:"nee",q5:"nee"});ok(u.key==="fr"&&dg(u)==="context.residentie=fr"&&u.status==="aanname"&&u.onzeker===true,"foyer volstaat: Frankrijk (q2 verborgen)");
  u=C({q1:"nee",q2:"ja",q3:"nee",q4:"nee",q5:"nee"});ok(u.key==="fr","verblijf volstaat zonder foyer: Frankrijk");
  u=C({q1:"nee",q2:"nee",q3:"ja",q4:"nee",q5:"nee"});ok(u.key==="fr","beroepsactiviteit volstaat");
  u=C({q1:"nee",q2:"nee",q3:"nee",q4:"ja",q5:"nee"});ok(u.key==="fr","centrum van economische belangen volstaat");
  u=C({q1:"ja",q3:"ja",q4:"ja",q5:"ander"});ok(u.key==="ander_land"&&dg(u)==="context.residentie=unknown"&&u.status==="onbekend","ander land dan Nederland: niet vastgesteld");
  // Verdragstoets.
  const V=(q6,q7,q8)=>{const o={q1:"ja",q3:"ja",q4:"ja",q5:"nl",q6};if(q7)o.q7=q7;if(q8)o.q8=q8;return C(o);};
  u=V("fr");ok(u.key==="fr","tehuis alleen in Frankrijk: Frankrijk");
  u=V("nl");ok(u.key==="nl"&&dg(u)==="context.residentie=non","tehuis alleen in Nederland: woonstaat Nederland, niet-resident");
  u=V("beide","fr");ok(u.key==="fr","tehuis in beide, levensbelangen Frankrijk");
  u=V("beide","nl");ok(u.key==="nl","tehuis in beide, levensbelangen Nederland");
  u=V("beide","niet_te_bepalen","fr");ok(u.key==="fr","levensbelangen niet te bepalen, gewoon verblijf Frankrijk");
  u=V("beide","niet_te_bepalen","nl");ok(u.key==="nl","levensbelangen niet te bepalen, gewoon verblijf Nederland");
  u=V("beide","niet_te_bepalen","niet_te_bepalen");ok(u.key==="verdrag_open"&&dg(u)==="context.residentie=unknown","verdragstoets komt niet verder: niet vastgesteld");
  u=V("geen",null,"nl");ok(u.key==="nl","geen tehuis, gewoon verblijf Nederland");
  u=V("geen",null,"niet_te_bepalen");ok(u.key==="verdrag_open","geen tehuis, verblijf niet te bepalen: niet vastgesteld");
  has(u.tekst,"nationaliteit","tekst noemt de laatste verdragsstappen als tekst");
  // Weet ik niet: nooit een gunstige aanname, nooit fr of non.
  const wn=[{q1:"weet_niet"},{q1:"ja",q3:"weet_niet"},{q1:"nee",q2:"weet_niet"},{q1:"nee",q2:"nee",q3:"nee",q4:"weet_niet"},{q1:"ja",q3:"nee",q4:"nee",q5:"weet_niet"},
    {q1:"ja",q3:"ja",q4:"ja",q5:"nl",q6:"weet_niet"},{q1:"ja",q3:"ja",q4:"ja",q5:"nl",q6:"beide",q7:"weet_niet"},{q1:"ja",q3:"ja",q4:"ja",q5:"nl",q6:"geen",q8:"weet_niet"}];
  wn.forEach(o=>{u=C(o);ok(u.key==="onbekend"&&dg(u)==="context.residentie=unknown"&&u.status==="onbekend","weet ik niet geeft geen voorstel: "+JSON.stringify(o));});
  // Foyer ja, maar een ander criterium onbekend: nog steeds niet vastgesteld (regelspecificatie C).
  u=C({q1:"ja",q3:"weet_niet",q4:"nee"});ok(u.key==="onbekend","één weet ik niet op C1 t/m C4 geeft niet vastgesteld");
  // Halve antwoorden geven geen uitkomst.
  ["{\"q1\":\"nee\"}","{\"q1\":\"ja\"}","{\"q1\":\"ja\",\"q3\":\"nee\",\"q4\":\"nee\"}","{\"q1\":\"nee\",\"q2\":\"nee\",\"q3\":\"nee\"}"].forEach(s=>{u=C(JSON.parse(s));ok(u.key==="open"&&u.doorgifte.length===0,"onvolledig geeft open: "+s);});
  // Verborgen antwoorden tellen niet mee.
  u=C({q1:"ja",q2:"weet_niet",q3:"nee",q4:"nee",q5:"nee"});ok(u.key==="fr","verborgen q2 telt niet mee, zijn antwoord blijft staan");ok(t.hulpWerk["c.q2"]==="weet_niet","antwoord blijft in de toestand");
  ok(!t.hulpHtml("c").includes('name="hulp-c-q2"'),"verborgen vraag staat niet in de DOM");
  // Markup.
  const m=t.hulpHtml("c");
  has(m,"<details","native details");has(m,"<fieldset","fieldset per vraag");has(m,"<legend>","legend");has(m,'type="radio"',"radio");has(m,"Weet ik niet","weet-ik-niet-optie");has(m,"Waarom:","waarom");has(m,"Zo controleer je dit:","hoe controleren");has(m,"BOI-IR-CHAMP-10","bron per vraag");
  ok(!/<details[^>]*\sopen/.test(m),"standaard dichtgeklapt");
  has(m,"gelezen 5 december 2026","bron met datum");has(m,"gelezen 4 december 2026","verdragsbron met eigen datum");
  has(strip(m).toLowerCase(),"voorlopige inschatting","label voorlopige inschatting in de intro");
}

// 3. Residentie Niet vastgesteld: geen bedragen, poortreden, contextkaart, hasTab1; doorgifte alleen op klik.
{
  const {t,el}=boot();
  volledig(t,"fr");t.renderAll();
  ok(t.hasTab1()&&t.fiscalGate().ok,"basis: volledig profiel, resident, poort open");
  const basis=t.taxCompute();
  near(basis.chosenBase,7300,"resident: micro-basis 7.300");near(t.socialCompute().amount,1357.8,"resident: sociaal 1.357,80");ok(basis.minTax===null,"resident: geen minimumheffing");
  has(strip(el("contextCard").innerHTML),"FR-resident","contextkaart: FR-resident");
  // Handmatig Niet vastgesteld.
  t.applyInput("context","residentie","unknown");t.state.tax.socialMode="patrimoine";t.renderAll();
  ok(t.hasTab1(),"hasTab1: Niet vastgesteld is een afgerond antwoord");
  ok(!t.fiscalGate().ok&&codes(t).includes("residentie"),"poortreden residentie");
  ok(t.fiscalGate().reasons.find(r=>r.code==="residentie").text==="fiscale residentie is niet vastgesteld (stap 1)","tekst van de poortreden");
  ok(t.socialCompute().amount===null,"geen sociale lasten bij residentie Niet vastgesteld");
  ok(t.lmpCheck()===null,"geen LMP-uitkomst");
  has(strip(el("taxResult").innerHTML),"Niet vastgesteld","Stap 6: Niet vastgesteld");has(strip(el("taxResult").innerHTML),"fiscale residentie is niet vastgesteld","reden zichtbaar in Stap 6");
  hasNot(strip(el("taxResult").innerHTML),"€ 7.300","geen bedrag in Stap 5");hasNot(strip(el("taxResult").innerHTML),"minimumheffing (art. 197 A CGI):","geen minimumheffing (€ 1.460 is hier alleen de kanaalkosten)");
  const cc=strip(el("contextCard").innerHTML);
  has(cc,"Residentie: Niet vastgesteld","contextkaart: Niet vastgesteld");has(cc,"Nog onbekend","contextkaart: statuslabel Nog onbekend");has(cc,"geen belasting- of sociale bedragen","contextkaart: waarschuwing");
  hasNot(cc,"Niet-resident","contextkaart noemt niet ten onrechte Niet-resident");
  ok(t.statusVan("context.residentie")==="onbekend","status Nog onbekend");
  has(strip(el("statusResidentie").innerHTML),"Nog onbekend","statuslabel naast het residentieveld");
  has(strip(sec(el("report").innerHTML,"reportKV")),"Niet vastgesteld","rapport: Niet vastgesteld");hasNot(strip(sec(el("report").innerHTML,"reportKV")),"€ 7.300","rapport: geen bedrag");
  ok(el("residentie").value==="unknown","select volgt de toestand");
  // Leeg blijft onafgerond.
  t.applyInput("context","residentie","");ok(!t.hasTab1()&&codes(t).includes("tab1")&&!codes(t).includes("residentie"),"leeg: Stap 1 en 2 onafgerond, geen residentie-reden");
  // Doorgifte alleen op klik.
  const b=boot();volledig(b.t,"fr");b.t.state.context.residentie="";b.t.state.context.residentie="fr";
  antwoord(b.t,"c",{q1:"weet_niet"});b.t.renderAll();
  ok(b.t.state.context.residentie==="fr","antwoorden wijzigen de residentie niet zonder klik");
  const h=b.t.hulpUitkomstHtml("c");has(h,"Gebruik dit: Niet vastgesteld","knop aanwezig, met de waarde");hasNot(h,"wijkt af","geen afwijkmelding meer");ok(b.t.state.context.residentie==="fr","veld niet overschreven");
  hasNot(strip(h),"€","weet ik niet toont geen bedragen");
  b.t.hulpKies("c");b.t.renderAll();
  ok(b.t.state.context.residentie==="unknown"&&b.t.statusVan("context.residentie")==="onbekend"&&codes(b.t).includes("residentie"),"na klik: Niet vastgesteld, status Nog onbekend, poortreden");
  // Fr-uitkomst: status aanname (voorlopige inschatting), poort weer open.
  antwoord(b.t,"c",{q1:"ja",q3:"nee",q4:"nee",q5:"nee"});b.t.hulpKies("c");b.t.renderAll();
  ok(b.t.state.context.residentie==="fr"&&b.t.statusVan("context.residentie")==="aanname"&&b.t.fiscalGate().ok,"fr via hulp: Aanname, poort open");
  has(strip(b.el("contextCard").innerHTML),"Aanname","contextkaart toont Aanname");
  W0(b.t);antwoord(b.t,"c",{q1:"nee",q2:"nee",q3:"nee",q4:"nee"});b.t.hulpKies("c");b.t.renderAll();
  ok(b.t.state.context.residentie==="non"&&b.t.statusVan("context.residentie")==="aanname","non via hulp: Aanname");
  // Een residentiewijziging wist het sociaal regime (bestaande reset blijft werken).
  ok(b.t.state.tax.socialMode==="","residentiewijziging wist socialMode");
}

// 4. Scenario resident versus niet-resident: identieke aannames, hand berekend, state ongewijzigd.
{
  const {t,el}=boot();
  volledig(t,"unknown");antwoord(t,"c",{q1:"ja",q3:"nee",q4:"nee",q5:"nee"});t.renderAll();
  const voor=JSON.stringify(t.state);
  const w=strip(t.hulpUitkomstHtml("c"));
  ok(JSON.stringify(t.state)===voor,"weergave wijzigt de toestand niet");
  has(w,"€ 7.300","belastbare basis 7.300 in beide kolommen");has(w,"€ 1.460","minimumheffing 1.460 (20% x 7.300)");has(w,"€ 1.358","sociale lasten 1.358");
  ok((w.match(/€ 7\.300/g)||[]).length===2,"basis in beide scenario's gelijk");
  has(w,"Niet van toepassing","resident: geen minimumheffing");has(w,"geen vaststelling","scenario's zijn geen vaststelling");has(w,"alleen de residentie verschilt","identieke aannames");
  // Direct vergelijken met de motor zelf.
  const resi=t.runAs({context:{residentie:"non"}},()=>t.taxCompute().minTax.amount);near(resi,1460,"runAs niet-resident: minimumheffing 1.460");
  ok(t.state.context.residentie==="unknown","runAs herstelt de residentie");
  // Onvolledig profiel: geen bedragen.
  const o=boot();o.t.state.context.residentie="unknown";antwoord(o.t,"c",{q1:"ja",q3:"nee",q4:"nee",q5:"nee"});
  const ow=strip(o.t.hulpUitkomstHtml("c"));has(ow,"Niet vastgesteld","onvolledig profiel: Niet vastgesteld");hasNot(ow,"€ 7.300","geen bedrag zonder profiel");
  // Weet ik niet: geen scenario-tabel met bedragen.
  antwoord(t,"c",{q1:"weet_niet"});hasNot(strip(t.hulpUitkomstHtml("c")),"€ 1.460","weet ik niet: geen minimumheffing getoond");
}

// 5. Regressie: bedragen voor volledig bevestigde profielen blijven gelijk (hand: zie volledig()).
{
  const fr=boot();volledig(fr.t,"fr");fr.t.renderAll();
  ok(fr.t.fiscalGate().ok,"resident: poort open");near(fr.t.taxCompute().chosenBase,7300,"resident basis");near(fr.t.socialCompute().amount,1357.8,"resident sociaal");ok(fr.t.taxCompute().minTax===null,"resident geen minimumheffing");
  const non=boot();volledig(non.t,"non");non.t.renderAll();
  ok(non.t.fiscalGate().ok,"niet-resident: poort open");near(non.t.taxCompute().chosenBase,7300,"niet-resident basis");near(non.t.socialCompute().amount,1357.8,"niet-resident sociaal");near(non.t.taxCompute().minTax.amount,1460,"niet-resident minimumheffing 1.460");
  has(strip(non.el("contextCard").innerHTML),"Niet-resident","contextkaart: Niet-resident");
  // Alle hulpen leeg: geen invloed op de berekening.
  ok(non.t.hulpUitkomst("c")===null&&non.t.hulpUitkomst("d")===null,"zonder antwoorden geen uitkomst");
  // D2 heeft sinds pakket 3 geen eigen vraag meer: de uitkomst volgt uit het profiel, maar schrijft nooit zelf iets.
  const voor=JSON.stringify(non.t.state);non.t.hulpUitkomst("d2");ok(JSON.stringify(non.t.state)===voor,"D2: uitkomst zonder vragen wijzigt niets");
}

// 6. Keuzehulp D: beslisregels (hand) en onderscheid bestaande verzekering versus mogelijke verzekeringsplicht.
{
  const {t}=boot();
  const D=o=>antwoord(t,"d",o);
  let u;
  u=D({q1:"fr",q2:"geen",q3:"nee",q5:"fr"});ok(u.key==="fr"&&dg(u)==="context.sociaal=fr"&&u.status==="aanname","woont in FR, werkt niet, aangesloten in FR: fr (voorlopig)");
  u=D({q1:"fr",q2:"alleen_fr",q5:"fr"});ok(u.key==="fr","werkt alleen in FR: fr");
  u=D({q1:"fr",q2:"geen",q3:"ja",q4:"nee",q5:"fr"});ok(u.key==="fr","pensioen zonder S1, aangesloten in FR: fr");
  u=D({q1:"nl",q2:"elders",q4:"ja",q5:"buiten"});ok(u.key==="eea"&&dg(u)==="context.sociaal=eea","afgegeven A1: ander EU/EER-stelsel");
  u=D({q1:"fr",q2:"geen",q3:"ja",q4:"ja",q5:"fr"});ok(u.key==="eea","afgegeven S1: ander EU/EER-stelsel");
  u=D({q1:"fr",q2:"geen",q3:"ja",q4:"aangevraagd",q5:"fr"});ok(u.key==="aangevraagd"&&dg(u)==="context.sociaal=unknown"&&u.status==="voorgenomen","S1 aangevraagd is niet afgegeven: nooit eea");
  u=D({q1:"nl",q2:"alleen_fr",q4:"nee",q5:"geen"});ok(u.key==="niet_vastgesteld"&&dg(u)==="context.sociaal=unknown","woont in NL, werkt in FR, geen verklaring: niet vastgesteld, geen fr");
  u=D({q1:"fr",q2:"meerdere",q4:"nee",q5:"fr"});ok(u.key==="niet_vastgesteld","werk in meerdere landen: niet vastgesteld");
  u=D({q1:"fr",q2:"geen",q3:"nee",q5:"buiten"});ok(u.key==="niet_vastgesteld","woont in FR maar buitenlandse aansluiting: niet fr");
  u=D({q1:"fr",q2:"geen",q3:"nee",q5:"geen"});ok(u.key==="niet_vastgesteld","nog nergens aangesloten: geen aanname fr");
  u=D({q1:"ander",q2:"geen",q3:"nee",q4:"nee",q5:"fr"});ok(u.key==="niet_vastgesteld","woonland ander dan FR: niet fr");
  [{q1:"fr",q2:"weet_niet"},{q1:"fr",q2:"geen",q3:"weet_niet"},{q1:"fr",q2:"geen",q3:"ja",q4:"weet_niet"},{q1:"fr",q2:"geen",q3:"nee",q5:"weet_niet"}].forEach(o=>{u=D(o);ok(u.key==="onbekend"&&dg(u)==="context.sociaal=unknown","weet ik niet: geen voorstel "+JSON.stringify(o));});
  [{q1:"fr"},{q1:"fr",q2:"geen"},{q1:"fr",q2:"geen",q3:"nee"},{q1:"nl",q2:"elders",q5:"buiten"}].forEach(o=>{u=D(o);ok(u.key==="open"&&u.doorgifte.length===0,"onvolledig: geen uitkomst "+JSON.stringify(o));});
  // q6 (voorgenomen of lopend) is optioneel en verandert de uitkomst niet.
  const a=D({q1:"fr",q2:"geen",q3:"nee",q5:"fr"}).key,b=D({q1:"fr",q2:"geen",q3:"nee",q5:"fr",q6:"voorgenomen"}).key;ok(a===b&&b==="fr","voorgenomen verhuur wijzigt de uitkomst niet");
  const wd=strip(t.hulpUitkomstHtml("d"));has(wd,"voorgenomen telt nooit als bestaande verzekering","voorgenomen telt nooit als bestaande verzekering of verklaring");
  D({q1:"fr",q2:"geen",q3:"nee",q5:"fr"});
  const w=strip(t.hulpUitkomstHtml("d"));
  has(w,"1. Bestaande verzekering","onderdeel 1: bestaande verzekering");has(w,"2. Mogelijke verzekeringsplicht door de verhuur","onderdeel 2: mogelijke verzekeringsplicht");
  has(w,"Niet vastgesteld","verzekeringsplicht door verhuur is niet vastgesteld");has(w,"nog te verifiëren","EU-regels als nog te verifiëren");has(w,"art. 11 en 13","EU-artikelen alleen als verwijzing");hasNot(w,"25","geen getal uit de SVB-bron");
  has(w,"Bij het Franse stelsel","feit: bestaande aansluiting uit eigen antwoord");
  const m=t.hulpHtml("d");has(m,"EU-regels, nog te verifiëren","uitleg met label");has(strip(m),"geen getal van","tool toont geen getal van de drempel");has(m,"Twee aparte vragen","onderscheid in de uitleg");
  // Doorgifte alleen op klik, status aanname.
  const c=boot();c.t.state.context.sociaal="";antwoord(c.t,"d",{q1:"fr",q2:"geen",q3:"nee",q5:"fr"});c.t.renderAll();
  ok(c.t.state.context.sociaal==="","geen doorgifte zonder klik");c.t.hulpKies("d");ok(c.t.state.context.sociaal==="fr"&&c.t.statusVan("context.sociaal")==="aanname","na klik: sociaal fr, Aanname");
  antwoord(c.t,"d",{q1:"fr",q2:"geen",q3:"ja",q4:"ja",q5:"fr"});c.t.hulpKies("d");ok(c.t.state.context.sociaal==="eea"&&c.t.statusVan("context.sociaal")==="aanname","eea via hulp: Aanname");
  antwoord(c.t,"d",{q1:"fr",q2:"meerdere",q4:"nee",q5:"fr"});c.t.hulpKies("d");ok(c.t.state.context.sociaal==="unknown"&&c.t.statusVan("context.sociaal")==="onbekend","niet vastgesteld via hulp: unknown, Nog onbekend");
}

// 7. Keuzehulp D2: regime uit de bestaande rekenregel, doorgifte alleen op klik.
{
  // Het fiscale huishouden is sinds pakket 3 het veld in stap 1 (geen eigen vraag in de hulp): de hulp toetst alleen als dat veld op Ja staat.
  const profiel=(t,extra)=>{volledig(t,"fr");t.state.tax.socialMode="";t.state.tax.householdScope="yes";if(extra)extra(t);t.renderAll();};
  const D2=t=>{W0(t);return t.hulpUitkomst("d2");};
  // Patrimoine: omzet 14.600 onder de drempel 23.000, LMNP, sociaal fr: 18,6% x 7.300 = 1.357,80.
  const {t}=boot();profiel(t);
  let u=D2(t);
  ok(u.key==="patrimoine"&&u.doorgifte.map(d=>d.pad+"="+d.waarde).join(",")==="tax.socialMode=patrimoine","omzet onder de drempel: prélèvements sociaux, alleen het regime wordt doorgegeven");
  ok(t.state.tax.socialMode===""&&t.state.tax.householdScope==="yes","de uitkomst vult niets in zonder klik");
  ok(t.socialCompute().amount===null,"zonder bevestiging geen sociale lasten");
  const before=JSON.stringify(t.state);const h=t.hulpUitkomstHtml("d2");ok(JSON.stringify(t.state)===before,"weergave en rekenhaak wijzigen de toestand niet");
  has(strip(h),"€ 1.358","tabel toont de uitkomst van de bestaande regel (1.357,80)");has(strip(h),"Niet vastgesteld","het andere regime blijft niet vastgesteld");has(strip(h),"€ 23.000","drempel uit Peil");has(strip(h),"€ 6.248","drempel chambres d'hôtes uit Peil");
  has(strip(h),"nog te verifiëren","grensoverschrijdend: nog te verifiëren");
  t.hulpKies("d2");t.renderAll();
  ok(t.state.tax.householdScope==="yes"&&t.state.tax.socialMode==="patrimoine","na klik: regime patrimoine, huishouden onaangeroerd (geen reset)");
  ok(t.statusVan("tax.socialMode")==="aanname","status: regime aanname");
  near(t.socialCompute().amount,1357.8,"sociale lasten na doorgifte 1.357,80");
  // Micro: omzet 146 x 200 = 29.200 boven 23.000, LMNP (otherIncome 40.000), classé: 6% x 29.200 = 1.752.
  const m=boot();profiel(m.t,x=>{x.state.marketing.avgPrice=200;x.state.tax.otherIncome=40000;});
  u=D2(m.t);ok(u.key==="micro"&&u.doorgifte[0].waarde==="micro","omzet boven de drempel: micro-social");
  m.t.hulpKies("d2");near(m.t.socialCompute().amount,1752,"micro-social 6% x 29.200 = 1.752");
  // Complex: niet geclassificeerd boven de drempel past in geen van beide regimes.
  const c=boot();profiel(c.t,x=>{x.state.marketing.avgPrice=200;x.state.tax.otherIncome=40000;x.applyInput("context","classificatie","geen");});
  u=D2(c.t);ok(u.key==="complex"&&u.doorgifte.length===0&&u.status==="onbekend","geen regime past: niet vastgesteld, niets doorgegeven");
  has(strip(c.t.hulpUitkomstHtml("d2")),"Niet vastgesteld: ","reden uit de rekenregel zichtbaar");
  // Sociaal onbekend: nooit een bedrag.
  const s=boot();profiel(s.t,x=>{x.state.context.sociaal="unknown";});u=D2(s.t);ok(u.key==="complex","sociaal Onbekend: geen regime");
  s.t.hulpKies("d2");ok(s.t.socialCompute().amount===null&&s.t.state.tax.socialMode==="","sociaal Onbekend: geen sociale lasten, regime blijft leeg");
  // Residentie Niet vastgesteld: de poort blokkeert de toets.
  const r=boot();profiel(r.t,x=>{x.state.context.residentie="unknown";});u=D2(r.t);ok(u.key==="vooraf"&&u.status==="onbekend","residentie Niet vastgesteld: eerst het profiel afronden");
  // Leeg profiel.
  const l=boot();l.t.state.tax.householdScope="yes";u=D2(l.t);ok(u.key==="vooraf","leeg profiel: geen voorstel");
  l.t.state.tax.householdScope="no";u=D2(l.t);ok(u.key==="omvang"&&u.doorgifte.length===0,"huishouden Nee of nog onbekend (het veld in stap 1): niets doorgeven");
  hasNot(l.t.hulpUitkomstHtml("d2"),"data-hulp-act=\"gebruik\"","geen knop Gebruik dit zonder voorstel");
  // De rekenmotor zelf is ongewijzigd: bestaande reden blijft.
  ok(t.socialCompute().kind==="patrimoine","socialCompute-uitkomst ongewijzigd");
}

// 8. load(): whitelist voor de nieuwe hulpen en de residentie.
{
  const x='<img src=x onerror=alert(1)>';
  const basis=extra=>({schema:3,context:{residentie:"unknown",sociaal:"fr",activiteit:"meuble_classe",soort:"meuble",classificatie:"geclassificeerd",start:"2024-12"},project:{},financials:{},tax:{},marketing:{},...extra});
  const {t}=boot(JSON.stringify(basis({hulp:{antw:{"c.q1":"ja","c.q5":"ander","c.q9":"ja","c.q1x":"ja","d.q1":"fr","d.q2":"zomaar","d.q6":"voorgenomen","d2.q1":"ja","d2.q2":"ja","c.q6":x,"__proto__.q1":"ja"},status:{"context.residentie":"onbekend","context.sociaal":"feit"}}})));
  const a=t.state.hulp;
  // Sinds pakket 3 blijven antwoorden van keuzehulpen in het geheugen: opgeslagen antwoorden worden niet meer geladen en veranderen het veld niet.
  ok(Object.keys(a.antw).length===0&&Object.keys(t.hulpWerk).length===0,"opgeslagen antwoorden van C, D en D2 worden niet geladen");
  ok(t.state.context.residentie==="unknown"&&t.state.context.sociaal==="fr","het veld verandert niet door oude antwoorden");
  ok(Object.keys(a.eerder).length===0,"geen afwijkend hulpresultaat (ander land geeft unknown, gelijk aan het veld): geen notitie");
  ok(t.state.context.residentie==="unknown"&&a.status["context.residentie"]==="onbekend"&&a.status["context.sociaal"]===undefined,"residentie unknown geladen; status feit genegeerd");
  ok(t.hasTab1()&&codes(t).includes("residentie"),"geladen residentie unknown geeft poortreden");
  const e=boot(JSON.stringify(basis({context:{residentie:x,sociaal:"fr",activiteit:"cdh",soort:"cdh",start:"2024-12"}})));
  ok(e.t.state.context.residentie===""&&!e.t.hasTab1(),"ongeldige residentie genegeerd");
  e.t.renderAll();for(const id of ["contextCard","hulp-c","hulp-c-uitkomst","hulp-d","hulp-d-uitkomst","hulp-d2","hulp-d2-uitkomst"])ok(!/<img|<script/.test(e.el(id).innerHTML),"geen ruwe html in "+id);
  // Opslaan en terugladen: alleen het veld blijft, de antwoorden van de hulp niet.
  const p=boot();antwoord(p.t,"c",{q1:"ja",q3:"nee",q4:"nee",q5:"nee"});p.t.applyInput("context","residentie","unknown");p.t.renderAll();
  const q=boot(p.store.gitekompas_v1);ok(Object.keys(q.t.hulpWerk).length===0&&!/"c\.q1"/.test(p.store.gitekompas_v1)&&q.t.state.context.residentie==="unknown","na herladen zijn de hulp-antwoorden weg (niet opgeslagen), de residentie blijft staan");
  ok(JSON.parse(p.store.gitekompas_v1).schema===4,"schema blijft 4");
}

// 9. Weergave en toegankelijkheid in de pagina: mounts gevuld, geen mutatie door renderAll, bestaande schermen ongewijzigd.
{
  const {t,el}=boot();volledig(t,"fr");antwoord(t,"c",{q1:"ja",q3:"nee",q4:"nee",q5:"nee"});t.hulpWerk["d.q1"]="fr";
  const voor=JSON.stringify(t.state);t.renderAll();t.renderAll();
  ok(JSON.stringify(t.state)===voor,"renderAll wijzigt de toestand niet (ook niet via runAs in de widgets)");
  for(const id of ["hulp-c","hulp-d","hulp-d2"])has(el(id).innerHTML,"<details","mount gevuld: "+id);
  for(const id of ["hulp-c","hulp-d"]){has(el(id).innerHTML,"<fieldset","fieldset in "+id);has(strip(el(id).innerHTML),"Wis mijn antwoorden","uitkomst in de uitleg zelf: "+id);}
  // Het uitkomstvlak is sinds pakket 3 een verborgen live-regio: leeg tot Gebruik dit iets meldt.
  for(const id of ["hulp-c-uitkomst","hulp-d-uitkomst","hulp-d2-uitkomst"])ok(el(id).innerHTML==="","uitkomstvlak leeg: "+id);
  ok(/<th scope="col"/.test(el("hulp-c").innerHTML)&&/<caption/.test(el("hulp-c").innerHTML),"scenario-tabel met caption en kolomkoppen");
  // Modus uit verbergt de uitleg, niet het veld.
  t.state.hulp.modus="uit";t.renderAll();ok(el("hulp-c").innerHTML==="","modus uit: geen uitleg");
  // Wis wist alleen de antwoorden van de eigen hulp (d en d2 delen geen prefix).
  t.state.hulp.modus="auto";t.hulpWis("d");ok(t.hulpWerk["d.q1"]===undefined&&t.hulpWerk["c.q1"]==="ja","Wis van d laat c staan");
  // Bestaande hulpen A en B blijven werken.
  t.applyInput("context","soort","meuble");ok(t.hulpHtml("b").includes("<details"),"hulp B onveranderd zichtbaar bij meublé");
}
}finally{globalThis.Date=RealDate}
console.log("GîteKompas V9: "+n+" controles geslaagd.");
