// Regressietests V18 (herstelronde na keuring): stap 7 en dashboard volgen de fiscale poort en open punten, banner Alle invoer bevestigd,
// melding Teruggezet bij de prijsbasis, GATE_STAP en open beslissing prijsbasis in stap 5, actie bij micro-toegang, één knop per hulp,
// uitleg bij Kopieer, status na reset van het sociaal regime, ZFRR één keer uitgeschreven, versielabel.
// Draaien: node tests/v18.test.mjs (geen netwerk, geen afhankelijkheden). Verwachtingen zijn met de hand bepaald.
import fs from "node:fs";
const html=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
const config=fs.readFileSync(new URL("../peil-config.js",import.meta.url),"utf8");
const script=html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]));
const init='  load();\n  setTab("t1");\n  renderAll();';
if(!script.includes(init))throw Error("test hook missing");
const expose=script.replace(init,init+'\n  window.test={state,renderAll,applyInput,fiscalGate,besluitRegels,stapStatus,stapBevestig,stapBevestigd,stapMelding,stapKlaar,dossierPunten,GATE_STAP,HULP_BESLUIT,hulpHtml,hulpCompactRegel,resetMeldingen,resetSocialMode,zetStatus,statusVan,besluitDashHtml,stapCtx,gateHtml,STAPPEN,hasTab3};\n');
const RealDate=Date;
const zetJaar=y=>{globalThis.Date=class extends RealDate{constructor(...a){a.length?super(...a):super(RealDate.UTC(y,5,1))}static now(){return RealDate.UTC(y,5,1)}}};
function boot(stored,extra){
  const win={};new Function("window",config)(win);
  const elements=new Map();
  const make=()=>({value:"",innerHTML:"",textContent:"",hidden:false,style:{},classList:{add(){},remove(){}},addEventListener(){},setAttribute(){},appendChild(){}});
  const doc={getElementById:id=>{if(!ids.has(id))throw Error("DOM id missing "+id);if(!elements.has(id))elements.set(id,make());return elements.get(id)},querySelectorAll:()=>[],createElement:()=>make()};
  const store={...(extra||{})};if(stored!==undefined)store.gitekompas_v1=typeof stored==="string"?stored:JSON.stringify(stored);
  const ls={getItem:k=>Object.hasOwn(store,k)?store[k]:null,setItem(k,v){store[k]=v},removeItem(k){delete store[k]}};
  new Function("window","document","localStorage",expose)(win,doc,ls);
  return {t:win.test,el:id=>elements.get(id),store};
}
let n=0;const ok=(v,m)=>{n++;if(!v)throw Error("FOUT: "+m)};
const has=(s,x,m)=>ok(String(s).includes(x),m+" (mist: "+x+")");
const hasNot=(s,x,m)=>ok(!String(s).includes(x),m+" (staat er toch: "+x+")");
const volledig=t=>{
  t.applyInput("context","soort","meuble");t.applyInput("context","classificatie","geclassificeerd");
  Object.assign(t.state.context,{residentie:"fr",sociaal:"fr",start:"2024-12",adres:"test",confirmedAddress:"test",commune:"test",insee:"12345"});
  Object.assign(t.state.project,{confirmed:"yes",eigenGebruik:0,unitCount:1});
  Object.assign(t.state.financials,{confirmed:"yes",opexEnergie:1000});
  // V22: een lege kostenpost blijft Dat weet ik nog niet, ook na bevestiging. Dit profiel zet elke andere post bewust op Werkelijk nul (eigen keuze), zodat het een volledig profiel zonder open punten blijft.
  ["opexInternet","opexVerz","opexSchoon","opexOnderhoud","opexAdmin","opexCFE","opexOverig"].forEach(k=>{ t.state.financials.opexStatus[k]="nul"; });
  Object.assign(t.state.marketing,{confirmed:"yes",avgPrice:100,occMid:40,occLow:20,occHigh:60,shareAirbnb:100,shareBooking:0,shareDirect:0,feeAirbnb:10,blockDays:0});
  Object.assign(t.state.tax,{omzetBron:"mid",regime:"reel",omzetVorig:10000,householdScope:"yes",socialMode:"patrimoine",startjaar:"nee",btwBasis:"excl"});
  t.state.hulp.status["tax.btwBasis"]="bevestigd";
};
const sectie=nr=>{const i=html.indexOf('<section id="stap-'+nr+'" class="stap"');const j=nr<7?html.indexOf('<section id="stap-'+(nr+1)+'" class="stap"'):html.indexOf("</main>");return html.slice(i,j)};
const strip=s=>String(s).replace(/<[^>]+>/g," ").replace(/\s+/g," ");


try{
zetJaar(2026);
const schoon=t=>{ // alle open beslissingen oplossen (prijs, bezetting, afschrijving) zodat alleen poort of melding kan blokkeren
  t.state.hulp.status["tax.depPct"]="bevestigd";t.applyInput("marketing","prijsBron","aanname");t.applyInput("marketing","bezettingBron","aanname");
};
const klaar=t=>{volledig(t);schoon(t);[1,2,6].forEach(k=>t.stapBevestig(k));t.renderAll();};

// 1. Versielabel.
{
  ok(/const VERSION = "1\.0 \(stappenmodel\)"/.test(html)&&!/V2-ontwikkeling/.test(html),"versielabel is 1.0 (stappenmodel)");
}

// 2. Stap 7 en dashboard: alles klaar en geen open punten geeft compleet; elke open beslissing, gesloten poort of melding geeft dat niet.
{
  const {t,el}=boot();klaar(t);
  ok(t.fiscalGate().ok&&t.dossierPunten().length===0,"basis: poort open en geen open punten");
  ok(t.stapStatus(7).k==="klaar"&&t.stapStatus(7).t==="compleet","basis: stap 7 compleet");
  has(el("dashOpen").innerHTML,"Open beslissingen","basis: dashboard zegt Open beslissingen: geen");
  has(strip(el("dashOpen").innerHTML),"geen onbekende of voorgenomen beslissingen","basis: geen open beslissingen");
  hasNot(el("report").innerHTML,"Voorlopig, onbevestigd","basis: dossierbanner neutraal");
  has(strip(el("report").innerHTML),"Alle invoer bevestigd","basis: Alle invoer bevestigd");
  // Gesloten poort: btw incl.
  t.state.tax.btwBasis="incl";t.renderAll();
  ok(!t.fiscalGate().ok,"btw incl: poort dicht");
  ok(t.stapStatus(7).k!=="klaar"&&t.stapStatus(7).ico==="!"&&t.stapStatus(7).t==="nog niet volledig","btw incl: stap 7 niet compleet, maar !");
  const d=strip(el("dashOpen").innerHTML);
  has(d,"Dossier: nog niet volledig, 1 reden waarom bedragen niet vastgesteld zijn","btw incl: dashboard noemt open punten");
  hasNot(d,"geen onbekende of voorgenomen beslissingen","btw incl: dashboard zegt niet dat er niets open is");
  has(el("dashOpen").innerHTML,'data-ga-stap="5"',"btw incl: link naar stap 5");
  hasNot(strip(el("report").innerHTML),"Alle invoer bevestigd","btw incl: dossierbanner Alle invoer bevestigd niet");
  has(strip(el("report").innerHTML),"Dossier: nog niet volledig","btw incl: dossier zegt nog niet volledig");
  t.state.tax.btwBasis="excl";t.renderAll();
  ok(t.stapStatus(7).k==="klaar","excl: weer compleet");
  // Startjaarconflict.
  t.state.context.start="2024-12";t.state.tax.startjaar="start";t.renderAll();
  ok(t.fiscalGate().reasons.some(r=>r.code==="startjaar")&&t.stapStatus(7).k!=="klaar","startjaarconflict: stap 7 niet compleet");
  ok(/Dossier: nog niet volledig/.test(strip(el("dashOpen").innerHTML))&&!/geen onbekende/.test(strip(el("dashOpen").innerHTML)),"startjaarconflict: dashboard");
  t.state.tax.startjaar="nee";t.renderAll();
  // Micro-toegang onbepaald.
  t.state.tax.regime="micro";t.state.tax.omzetVorig=null;t.state.tax.omzetVorig2=null;t.renderAll();
  ok(t.fiscalGate().reasons.some(r=>r.code==="micro")&&t.stapStatus(7).k!=="klaar","micro-toegang onbepaald: stap 7 niet compleet");
  has(strip(el("dashOpen").innerHTML),"Dossier: nog niet volledig","micro: dashboard");
  has(strip(el("report").innerHTML),"Niet vastgesteld: micro-toegang niet bepaald; vul omzet vorig jaar in, stap 5","micro: poortreden noemt de actie in het dossier");
  has(strip(el("taxResult").innerHTML),"Niet vastgesteld: micro-toegang niet bepaald; vul omzet vorig jaar in, stap 5","micro: poortreden noemt de actie in stap 6");
  has(strip(t.gateHtml(t.fiscalGate())),"vul omzet vorig jaar in, stap 5","micro: gateHtml");
  ok(t.fiscalGate().reasons.find(r=>r.code==="micro").text==="micro-toegang niet bepaald","micro: de reden zelf is ongewijzigd (vingerafdruk stappen.test)");
  ok(t.GATE_STAP.micro===5,"micro hoort bij stap 5");
  t.state.tax.regime="reel";t.renderAll();
  ok(t.stapStatus(7).k==="klaar","réel: weer compleet");
  // Residentie onbekend/leeg.
  t.state.context.residentie="";t.renderAll();
  ok(!t.fiscalGate().ok&&t.stapStatus(7).k!=="klaar","residentie leeg: stap 7 niet compleet");
  ok(/Dossier: nog niet volledig|Open beslissingen \(/.test(strip(el("dashOpen").innerHTML))&&!/geen onbekende/.test(strip(el("dashOpen").innerHTML)),"residentie leeg: dashboard zegt niet dat niets open is");
}
{
  // Dashboard met open beslissingen toont de lijst en het aantal; nextStap valt niet op 7.
  const {t,el}=boot();klaar(t);t.state.tax.btwBasis="incl";t.state.marketing.prijsBron="";t.state.hulp.status["marketing.prijsBron"]="onbekend";t.renderAll();
  has(strip(el("dashOpen").innerHTML),"Open beslissingen (","open beslissingen: lijst blijft");
  ok(!/Open beslissingen: geen/.test(strip(el("dashOpen").innerHTML)),"open beslissingen: niet geen");
  ok(!/Ga verder met stap 7|dossier \(stap 7\)/i.test(el("dashGo").textContent),"dashboardknop wijst niet naar stap 7 zolang er iets open is: "+el("dashGo").textContent);
}

// 3. Prijsbasis: melding Teruggezet, GATE_STAP en open beslissing in stap 5.
{
  const {t,el}=boot();klaar(t);
  ok(t.GATE_STAP.btwbasis===5&&t.HULP_BESLUIT.btw.stap===5,"GATE_STAP btwbasis en besluit btw wijzen naar stap 5");
  ok(t.stapBevestigd(5)&&!Object.hasOwn(t.stapMelding,5),"stap 5 bevestigd, geen melding");
  t.applyInput("tax","btwBasis","incl");t.renderAll();
  ok(Object.hasOwn(t.stapMelding,5)&&/prijsbasis/.test(t.stapMelding[5].reden)&&t.stapMelding[5].veld==="btwBasis","btwBasis wijzigen na bevestiging: melding Teruggezet bij stap 5 met knop naar het veld");
  ok(t.stapStatus(5).k==="open"&&t.stapStatus(5).t==="teruggezet, controleer","stap 5 toont ! teruggezet");
  has(el("stapMelding-5").innerHTML,"Teruggezet:","melding zichtbaar in stap 5");
  t.stapBevestig(5);ok(!Object.hasOwn(t.stapMelding,5),"opnieuw bevestigen haalt de melding weg");
  // Dat weet ik nog niet (status onbekend zonder applyInput): de open beslissing staat in stap 5.
  t.applyInput("tax","btwBasis","excl");t.stapBevestig(5);
  t.zetStatus("tax.btwBasis","onbekend");t.renderAll();
  const bt=t.besluitRegels().find(x=>x.id==="btw");
  ok(bt.status==="onbekend"&&bt.stap===5,"open beslissing prijsbasis hoort bij stap 5");
  ok(t.stapStatus(5).k==="open","stap 5 toont ! bij open prijsbasis");
  ok(t.dossierPunten().every(p=>p.stap===5)&&t.dossierPunten().length>=2,"de punten van de prijsbasis staan bij stap 5: "+JSON.stringify(t.dossierPunten()));
}

// 4. Eén knop per hulp: de compacte regel heeft geen eigen knop; de samenvatting is de enige.
{
  const {t}=boot();t.state.journey="operate";t.renderAll();
  for(const id of ["c","a","d","zfrr","btw"]){
    const h=t.hulpHtml(id);
    ok(!h.includes('data-hulp-act="open"'),"hulp "+id+": geen tweede knop naar dezelfde hulp");
    ok((h.match(/<summary/g)||[]).length===1,"hulp "+id+": één samenvatting");
  }
  ok(t.hulpHtml("c").includes('data-hulp-regel="c"')&&t.hulpHtml("c").includes("Nog open"),"de compacte regel blijft als tekst");
}

// 5. Kopieer-uitleg.
{
  const d=sectie(7);
  ok(d.includes("Plak de tekst in een document of in je dossier op DossierFrankrijk; er is geen automatische koppeling")&&d.indexOf("btnKopieer")<d.indexOf("Plak de tekst"),"uitleg bij Kopieer als tekst");
}

// 6. Reset van het sociaal regime: nooit bevestigd op een lege waarde.
{
  const {t}=boot();volledig(t);t.zetStatus("tax.socialMode","bevestigd");t.renderAll();
  ok(t.state.tax.socialMode==="patrimoine"&&t.statusVan("tax.socialMode")==="bevestigd","vooraf: sociaal regime bevestigd");
  t.applyInput("context","residentie","non");t.renderAll();
  ok(t.state.tax.socialMode==="","sociaal regime teruggevallen naar leeg");
  ok(t.statusVan("tax.socialMode")==="onbekend"&&t.state.hulp.status["tax.socialMode"]==="onbekend","status volgt: Nog onbekend, niet bevestigd op een lege waarde");
  ok(Object.hasOwn(t.resetMeldingen,"socialMode"),"de melding blijft");
  const rij=t.besluitRegels().find(x=>x.id==="d2");
  ok(rij&&rij.status==="onbekend","besluitregel d2: Nog onbekend");
}

// 7. ZFRR één keer uitgeschreven in de uitleg van stap 6, zonder de lijst te openen.
{
  const {t}=boot();
  const doel=t.STAPPEN[6].doel;
  ok((doel.match(/Zones France ruralités revitalisation/g)||[]).length===1&&doel.includes("ZFRR (Zones France ruralités revitalisation)"),"stap 6: ZFRR één keer uitgeschreven");
  ok(sectie(6).includes('id="stapDoel-6">')&&sectie(6).includes("ZFRR (Zones France ruralités revitalisation)"),"zelfde tekst in de vaste html");
  ok(!/<details[^>]* open/.test(t.hulpHtml("zfrr")),"de ZFRR-lijst blijft dicht");
}

// 11. Hercontrole: een onbevestigde stap telt als open punt in dossierPunten, en de schema-3-migratie zet de status van depPct niet bij elke herlaad terug.
{
  zetJaar(new RealDate().getFullYear());
  const v=boot({}); volledig(v.t);
  Object.assign(v.t.state.stappen.bevestigd,{1:"2026-12-05",2:"2026-12-05",6:"2026-12-05"}); v.t.renderAll();
  ok(!v.t.dossierPunten().some(p=>p.tekst==="stap nog niet bevestigd"&&p.stap===6),"bevestigde stap 6 is geen open punt");
  v.t.state.stappen.bevestigd[6]=""; v.t.renderAll();
  ok(v.t.dossierPunten().some(p=>p.tekst==="stap nog niet bevestigd"&&p.stap===6),"onbevestigde stap 6 is een open punt (dashboard en banner volgen stap 7)");
  v.t.state.stappen.bevestigd[6]="2026-12-05"; v.t.applyInput("tax","depPct",0); v.t.state.hulp.status["tax.depPct"]="bevestigd"; v.t.renderAll();
  const opgeslagen=v.store.gitekompas_v1;
  const w=boot(opgeslagen);
  ok(w.t.state.hulp.status["tax.depPct"]==="bevestigd","herladen zet de bevestigde status van depPct 0 niet terug op onbekend (schema 4)");
}
}finally{globalThis.Date=RealDate;}
console.log("GîteKompas V18: "+n+" controles geslaagd.");
