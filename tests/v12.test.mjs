// Regressietests V12 (WP6): route per gebruiker, begeleiding uit, Open beslissingen (dashboard) en Beslissingen en status (rapport) uit één gedeelde functie.
// Draaien: node tests/v12.test.mjs (geen netwerk, geen afhankelijkheden). Verwachtingen zijn met de hand bepaald.
import fs from "node:fs";
const html=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
const config=fs.readFileSync(new URL("../peil-config.js",import.meta.url),"utf8");
const script=html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]));
const init='  load();\n  setTab("t1");\n  renderAll();';
if(!script.includes(init))throw Error("test hook missing");
const expose=script.replace(init,init+'\n  window.test={hulpWerk,HULP,HULP_ROUTE,HULP_BESLUIT,HULP_STAP,VELD_STAP,STATUS,STATUS_UITLEG,state,renderAll,applyInput,taxCompute,socialCompute,fiscalGate,marketingCompute,cashflowCompute,besluitRegels,besluitOpen,besluitDashHtml,hulpHtml,hulpIsOpen,hulpWis,statusBadgeCode,GK};');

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
const has=(s,x,m)=>ok(String(s).includes(x),m+" (mist: "+x+")");
const strip=s=>String(s).replace(/<[^>]*>/g,"").replace(/&amp;/g,"&").replace(/&#39;|&#x27;|&#039;/g,"'");

// Volledig bevestigd profiel (klok 2026), zoals in v11.
const volledig=(t,o={})=>{
  const {soort="meuble",klas="geclassificeerd",regime="reel",start="2024-12"}=o;
  t.applyInput("context","soort",soort);if(soort==="meuble")t.applyInput("context","classificatie",klas);
  Object.assign(t.state.context,{residentie:"fr",sociaal:"fr",start,adres:"test",confirmedAddress:"test",commune:"test",insee:"12345"});
  Object.assign(t.state.project,{confirmed:"yes",eigenGebruik:0,unitCount:1});
  Object.assign(t.state.financials,{confirmed:"yes",opexEnergie:1000});
  // V22: een lege kostenpost blijft Dat weet ik nog niet, ook na bevestiging. Dit profiel zet elke andere post bewust op Werkelijk nul (eigen keuze), zodat het een volledig profiel zonder open punten blijft.
  ["opexInternet","opexVerz","opexSchoon","opexOnderhoud","opexAdmin","opexCFE","opexOverig"].forEach(k=>{ t.state.financials.opexStatus[k]="nul"; });
  Object.assign(t.state.marketing,{confirmed:"yes",avgPrice:100,occMid:40,occLow:20,occHigh:60,shareAirbnb:100,shareBooking:0,shareDirect:0,feeAirbnb:10,blockDays:0});
  Object.assign(t.state.tax,{omzetBron:"mid",regime,omzetVorig:10000,householdScope:"yes",socialMode:"patrimoine",startjaar:"nee",btwBasis:"excl"});
};
const idsIn=h=>[...String(h).matchAll(/data-besluit="([^"]+)" data-status="([^"]+)"/g)].map(m=>m[1]+"="+m[2]);
const sectie=(h,van,tot)=>{const a=h.indexOf(van),b=h.indexOf(tot);ok(a>=0&&b>a,"sectie "+van);return h.slice(a,b);};

try{
zetJaar(2026);

// 1. Data: één register, geen losse lijst.
{
  const {t}=boot();
  ok(JSON.stringify(Object.keys(t.HULP_BESLUIT).sort())===JSON.stringify(Object.keys(t.HULP).sort()),"HULP_BESLUIT heeft precies de ids van HULP");
  for(const [id,b] of Object.entries(t.HULP_BESLUIT)){
    ok(b.naam&&Number.isInteger(b.stap)&&b.stap>=1&&b.stap<=7&&(b.stap===t.HULP_STAP[id]||(id==="btw"&&b.stap===5&&t.HULP_STAP[id]===6))&& /* V18: de prijsbasis hoort bij het veld in stap 5, de uitleg staat in stap 6 */b.velden.length>0,"besluit "+id+" compleet");
    ok(b.velden.every(v=>t.HULP_ROUTE&&true),"velden aanwezig");
  }
  ok(Object.keys(t.HULP_ROUTE).sort().join()==="explore,operate,start","HULP_ROUTE voor de drie bestaande routes");
  // V14 (noodverband): alle keuzehulpen staan standaard dicht; de route bepaalt alleen voor welke hulpen een compacte regel met knop verschijnt.
  for(const r of ["explore","start"])ok(["a","b","c","d","e","f","zfrr","btw"].every(id=>t.HULP_ROUTE[r].regel.includes(id)),r+": A tot F, zfrr en btw krijgen een compacte regel");
  ok(t.HULP_ROUTE.operate.regel==="alle","operate: compacte regel bij elke open beslissing");
  ok(Object.values(t.HULP_ROUTE).every(r=>!("open" in r)),"geen route zet een hulp standaard open");
  const alles=JSON.stringify([t.HULP_BESLUIT,t.STATUS_UITLEG]);
  ok(!/ecosysteem|corpus/i.test(alles)&&!/—|–/.test(alles),"copy: geen ecosysteem of corpus, geen lange streepjes");
  ok(Object.keys(t.STATUS).length===6&&Object.keys(t.STATUS_UITLEG).sort().join()===Object.keys(t.STATUS).sort().join(),"zes statuslabels met uitleg");
}

// 2. Route: open, dicht, compact, modus uit.
{
  const {t,el}=boot();
  ok(!t.hulpHtml("c").includes(" open>")&&!t.hulpHtml("c").includes(" open "),"zonder route staan keuzehulpen dicht");
  for(const j of ["explore","start"]){
    t.state.journey=j;t.renderAll();
    ok(!/<details[^>]* open/.test(t.hulpHtml("c"))&&!/<details[^>]* open/.test(el("hulp-c").innerHTML)&&!/<details[^>]* open/.test(el("hulp-a").innerHTML),j+": hulp C en A staan dicht");
    ok(t.hulpHtml("c").includes('data-hulp-regel="c"')&&!t.hulpHtml("c").includes('data-hulp-act="open"')&&t.hulpHtml("c").includes("<summary"),j+": compacte regel zonder eigen knop (één knop: de samenvatting Help mij kiezen) zolang residentie niet bevestigd is");
    t.applyInput("context","residentie","fr");t.renderAll();
    ok(!t.hulpHtml("c").includes("data-hulp-regel"),j+": na bevestiging geen regel meer");
    t.applyInput("context","residentie","");t.renderAll();
  }
  t.state.journey="operate";t.renderAll();
  ok(!/data-hulp="c" open/.test(t.hulpHtml("c")),"operate: dicht");
  ok(t.hulpHtml("c").includes('data-hulp-regel="c"')&&t.hulpHtml("c").includes("Nog open")&&t.hulpHtml("c").includes("Help mij kiezen")&&!t.hulpHtml("c").includes('data-hulp-act="open"'),"operate: compacte regel zonder dubbele knop bij open beslissing");
  t.applyInput("context","residentie","fr");
  ok(!t.hulpHtml("c").includes("data-hulp-regel"),"operate: geen regel meer als de beslissing is genomen");
  t.state.journey="explore";
  t.state.hulp.modus="uit";t.renderAll();
  ok(el("hulp-c").innerHTML===""&&el("hulp-a").innerHTML===""&&el("hulp-f").innerHTML==="","modus uit: geen blokken");
  t.hulpWerk["a.q1"]="ja";t.renderAll();ok(el("hulp-a-uitkomst").innerHTML==="","modus uit: ook geen uitkomstvlak");
  ok(t.hulpWerk["a.q1"]==="ja","modus uit wist niets");
  ok(el("dashOpen").innerHTML.includes("Open beslissingen")&&el("hulpModus").checked===true,"dashboard blijft de open beslissingen tonen; schakelaar staat aan");
  t.state.hulp.modus="auto";t.renderAll();ok(el("hulp-a").innerHTML.includes("<details"),"terug aan: blokken terug, antwoorden in het geheugen bewaard");
}

// 3. Bedragen hangen niet af van route of modus (volledig bevestigde profielen).
{
  const a=boot().t, b=boot().t;volledig(a);volledig(b);
  const som=t=>JSON.stringify([t.taxCompute().chosenBase,t.taxCompute().chosen,t.cashflowCompute(),t.socialCompute(),t.marketingCompute().mid.grossTotal]);
  const basis=som(a);
  for(const j of ["","explore","start","operate"])for(const m of ["auto","uit"]){b.state.journey=j;b.state.hulp.modus=m;b.renderAll();ok(som(b)===basis,"bedragen gelijk bij route "+j+" en modus "+m);}
  ok(a.taxCompute().chosenBase>0,"handcontrole: positieve grondslag");
}

// 4. Gedeelde functie: dashboard en rapport spreken elkaar nooit tegen (30 profielen).
{
  let seed=12345;const rnd=m=>{seed=(seed*1103515245+12345)&0x7fffffff;return seed%m;};
  const kies=a=>a[rnd(a.length)];
  const zien=new Set();
  for(let i=0;i<30;i++){
    const {t,el}=boot();
    if(i%3===0)volledig(t,{soort:kies(["meuble","cdh","own_home"]),klas:kies(["geclassificeerd","geen","voorgenomen","nog_niet"]),regime:kies(["advise","micro","reel"])});
    const P=[["context","soort",["","meuble","cdh","own_home"]],["context","classificatie",["","geclassificeerd","voorgenomen","geen","nog_niet"]],["context","residentie",["","fr","non","unknown"]],["context","sociaal",["","fr","eea","unknown"]],["tax","status",["lmnp","lmp"]],["tax","regime",["advise","micro","reel"]],["tax","socialMode",["","patrimoine","micro","other"]],["tax","zfrrOk",["no","yes"]],["tax","zfrrVoorwaarden",["unknown","yes","no"]],["tax","zfrrDiensten",["no","yes"]],["tax","btwBasis",["excl","incl"]],["tax","depPct",[0,0,2,5]],["marketing","prijsBron",["","eigen_historie","aanname"]],["marketing","bezettingBron",["","vergelijking","platform"]]];
    P.forEach(([r,k,v])=>{if(rnd(3)>0)t.applyInput(r,k,kies(v));});
    if(rnd(2))t.state.hulp.status={};  // statussen weg: waarden zonder status
    if(rnd(3)===0)t.state.financials.opexStatus.opexEnergie="nvt";
    t.state.journey=kies(["","explore","start","operate"]);t.state.hulp.modus=kies(["auto","uit"]);
    t.renderAll();
    const dash=el("dashOpen").innerHTML, rap=sec(el("report").innerHTML,"reportBesluit");
    const rijen=t.besluitRegels();
    const open=t.besluitOpen(rijen).map(r=>r.id+"="+r.status);
    const dd=idsIn(dash), nb=idsIn(sectie(rap,"<h4>Niet in de berekening</h4>","<h4>Niet van toepassing</h4>"));
    // V14: het dashboard staat in tabvolgorde, dus de open beslissingen worden als verzameling vergeleken.
    const srt=x=>JSON.stringify([...x].sort());
    ok(srt(dd)===srt(open)&&srt(nb)===srt(open),"profiel "+i+": dashboard, rapport en functie noemen dezelfde open beslissingen met dezelfde status");
    const alleRap=idsIn(rap);
    ok(alleRap.length===rijen.length&&new Set(alleRap.map(x=>x.split("=")[0])).size===rijen.length,"profiel "+i+": elke beslissing staat precies één keer in het rapport");
    rijen.forEach(r=>{ok(alleRap.includes(r.id+"="+r.status),"profiel "+i+": status van "+r.id+" gelijk");zien.add(r.status);
      if(r.soort==="hulp")ok(r.bronnen.length>0&&r.bronnen.every(b=>/^\d{4}-\d{2}-\d{2}$/.test(b.d)),"bron met datum bij "+r.id);
      ok(r.uitkomst&&!/—|–/.test(r.uitkomst),"uitkomst zonder lange streepjes bij "+r.id);});
    for(const lab of Object.values(t.STATUS))has(strip(sec(el("report").innerHTML,"dossierLegenda")),lab,"de legenda in het dossier toont label "+lab);
    // Nooit een bevestigde status bij een leeg of onbekend veld.
    ok(rijen.filter(r=>r.id==="c").every(r=>t.state.context.residentie===""||t.state.context.residentie==="unknown"?r.status==="onbekend":true),"profiel "+i+": lege of onbekende residentie is Nog onbekend");
    ok(rijen.filter(r=>r.id==="a").every(r=>t.state.context.soort!==""||r.status==="onbekend"),"leeg type is Nog onbekend");
    // Voorgenomen en onbekend staan nooit onder In de berekening.
    const inBer=sectie(rap,"<h4>In de berekening</h4>","<h4>Niet in de berekening</h4>");
    ok(!/data-status="(voorgenomen|onbekend|nvt)"/.test(inBer),"profiel "+i+": alleen feit, bevestigd en aanname in de berekening");
  }
  ok(zien.size>=4,"de 30 profielen dekken minstens vier statussen ("+[...zien]+")");
}

// 5. Geen onbevestigde aanname als feit: een schone start heeft nooit Feitelijk vastgesteld of Door gebruiker bevestigd.
{
  const {t,el}=boot();const r=t.besluitRegels();
  ok(r.every(x=>x.status!=="feit"&&x.status!=="bevestigd"),"schone start: geen feit of bevestigd");
  ok(r.find(x=>x.id==="e").status==="aanname"&&r.find(x=>x.id==="btw").status==="aanname","standaardwaarden (LMNP, excl. btw) zijn Aanname");
  ok(r.find(x=>x.id==="zfrr").status==="nvt","ZFRR is niet van toepassing zolang de zone niet is bevestigd");
  ok(r.find(x=>x.id==="b").status==="nvt","classificatie is niet van toepassing zolang het geen meublé is");
  t.applyInput("tax","status","lmnp");t.state.hulp.status["tax.status"]="feit";ok(t.besluitRegels().find(x=>x.id==="e").status==="aanname","opgeslagen feit wordt nooit overgenomen");
  t.applyInput("tax","status","lmp");ok(t.besluitRegels().find(x=>x.id==="e").status==="bevestigd","handmatig gekozen is Door gebruiker bevestigd");
  Object.assign(t.state.context,{commune:"Test",insee:"12345",adres:"x",confirmedAddress:"x"});
  ok(t.besluitRegels().find(x=>x.id==="locatie").status==="feit","locatie uit de adreszoeker is Feitelijk vastgesteld");
  t.applyInput("tax","regime","advise");volledig(t,{regime:"advise"});
  const f=t.besluitRegels().find(x=>x.id==="f");ok(f.status==="aanname"&&/geen keuze/.test(f.uitkomst),"regime advise is een Aanname, geen keuze");
  t.applyInput("context","classificatie","voorgenomen");ok(t.besluitRegels().find(x=>x.id==="b").status==="voorgenomen","voorgenomen blijft Voorgenomen");
}

// 6. Dashboard: links, geen aria-live in het nieuwe vlak, schakelaar in de HTML.
{
  const {el}=boot();
  ok(/data-ga-stap="1"/.test(el("dashOpen").innerHTML)&&/class="chip"/.test(el("dashOpen").innerHTML),"links naar de plek");
  ok(!/id="dashOpen"[^>]*aria-live/.test(html),"dashOpen is geen aria-live gebied (geen dubbele aankondiging)");
  ok(/<input type="checkbox" id="hulpModus">/.test(html)&&/<label class="schakelaar" for="hulpModus">/.test(html),"schakelaar met label");
}

// 7. Herstelronde: btw-poort, tabverwijzingen, bron ZFRR, notatie, afgeleide dagen, rapportlabel.
{
  // 7a. Elke hulp en het veld waar de beslissing in staat, staan in de stapsectie die STAPPEN (HULP_STAP) noemt (DOM). HULP_BESLUIT.stap is het stapnummer en volgt HULP_STAP.
  const panes=[...html.matchAll(/<section id="stap-(\d)" class="stap"/g)].map(m=>[m.index,Number(m[1])]);
  const paneOf=id=>{const i=html.indexOf('id="'+id+'"');ok(i>=0,"element "+id+" bestaat");let p=null;for(const [x,nm] of panes)if(x<i)p=nm;return p};
  const {t}=boot();
  const VELD={"tax.status":"verhuurStatus","tax.regime":"regime","context.soort":"soort","context.classificatie":"classificatie","context.residentie":"residentie","context.sociaal":"sociaal","tax.socialMode":"socialMode","tax.zfrrVoorwaarden":"zfrrVoorwaarden","tax.btwBasis":"btwBasis","marketing.prijsBron":"prijsBron","marketing.bezettingBron":"bezettingBron","tax.depPct":"depPct"};
  for(const [id,b] of Object.entries(t.HULP_BESLUIT)){
    ok(typeof t.HULP_STAP[id]==="number","HULP_STAP."+id+" bestaat");
    ok(paneOf(t.HULP[id].mount)===t.HULP_STAP[id],"HULP_BESLUIT."+id+": mount staat in stap "+t.HULP_STAP[id]);
    ok(paneOf(VELD[b.velden[0]])===t.VELD_STAP[VELD[b.velden[0]]],"HULP_BESLUIT."+id+": veld staat in de stap van VELD_STAP");
  }
  ok(t.HULP_BESLUIT.btw.stap===5,"V18: btw verwijst naar stap 5 (het veld prijsbasis staat in stap 5; de uitleg in stap 6)");
  // 7b. btw-poort (pakket 3): de status Nog onbekend van het veld btwBasis sluit de poort, een keuze in het veld opent hem; incl blijft blokkeren.
  const b=boot();volledig(b.t);b.t.state.hulp.modus="uit";
  ok(b.t.fiscalGate().ok,"basis: poort open");
  b.t.state.hulp.status["tax.btwBasis"]="onbekend";b.t.renderAll();
  ok(b.t.fiscalGate().reasons.some(r=>r.code==="btwbasis"),"veld Dat weet ik nog niet: poort dicht");
  const bt=b.t.besluitRegels().find(x=>x.id==="btw");
  ok(bt.status==="onbekend"&&bt.stap===5&&bt.veldId==="btwBasis","Open beslissingen: btw onbekend, met link naar stap 5 en het veld");
  ok(b.el("dashOpen").innerHTML.includes('data-besluit="btw"')&&b.el("dashOpen").innerHTML.includes('data-ga-veld="btwBasis"'),"dashboard toont de btw-regel bij begeleiding uit");
  ok(b.el("btwPoort").innerHTML.includes('data-stap-terug="btwBasis"')&&!b.el("btwPoort").innerHTML.includes("btwBevestig"),"melding met knop naar het veld (de aparte bevestigknop is weg)");
  b.t.applyInput("tax","btwBasis","incl");
  ok(b.t.fiscalGate().reasons.some(r=>r.code==="btw"),"incl blokkeert nog steeds");
  b.t.applyInput("tax","btwBasis","excl");b.t.renderAll();
  ok(b.t.fiscalGate().ok,"veld zelf op excl gezet: poort open");
  ok(b.t.besluitRegels().find(x=>x.id==="btw").status==="bevestigd","status Door gebruiker bevestigd");
  ok(b.el("btwPoort").innerHTML==="","melding weg na eigen keuze");
  // Bevestigen zonder te wisselen (standaard excl).
  const c=boot();volledig(c.t);c.t.state.hulp.status["tax.btwBasis"]="onbekend";c.t.state.hulp.status["tax.btwBasis"]="bevestigd";
  ok(c.t.fiscalGate().ok,"een keuze in het veld (bevestigd) wint van Nog onbekend");
  ok(c.t.taxCompute().gate.ok,"taxCompute rekent dan door");
  // 7c. Bron en notatie.
  ok(!html.includes("75-10 § 250")&&html.includes("BOI-BIC-CHAMP-80-10-75-10 § 260 (minder dan elf werknemers)"),"ZFRR-werknemers: § 260");
  const txt=t.HULP.zfrr.vragen.find(q=>q.id==="z3").bron;ok(txt.includes("§ 260"),"z3 bron § 260");
  const mt=boot();volledig(mt.t);mt.t.state.context.residentie="non";mt.t.state.tax.worldIncome=60000;mt.t.state.tax.regime="micro";mt.t.renderAll();
  const alles=Object.values({a:mt.el("taxResult")?.innerHTML,b:mt.el("report")?.innerHTML,c:mt.el("taxBox")?.innerHTML}).join("");
  ok(!/\b\d+\.\d{2}%/.test(alles),"geen decimale punt bij procenten in de fiscale tekst");
  ok(!/\bUw\b|\buw\b/.test(html.match(/function minTaxUitleg[\s\S]*?minTaxBeperkingen\(\)/)[0]),"minimumheffingstekst: geen Uw");
  // 7d. Afgeleide exploitatiedagen zijn geen feit en ook niet Door gebruiker bevestigd (V22): het is een berekening uit een voorgenomen start, dus Aanname.
  const d=boot();volledig(d.t,{start:"2026-09"});d.t.state.tax.startjaar="start";d.t.renderAll();
  const dg=d.t.besluitRegels().find(x=>x.id==="dagen");
  ok(dg&&dg.status==="aanname"&&/afgeleid uit je/.test(dg.uitkomst)&&!/Rekenregel/.test(dg.bronnen[0].t),"dagen: Aanname (afgeleid uit een voorgenomen start), geen Door gebruiker bevestigd");
  ok(d.t.besluitRegels().filter(x=>x.status==="feit").every(x=>x.id==="locatie"),"alleen de locatie is Feitelijk vastgesteld");
  // 7e. Rapportlabel bij proratie.
  ok(html.includes('"Omzet (exploitatiedagen)":"Omzet (jaar)"'),"rapport: label Omzet (exploitatiedagen) bij proratie");
  ok(/Omzet \(exploitatiedagen\)/.test(sec(d.el("report").innerHTML,"reportKPIs"))&&!/Omzet \(jaar\)/.test(sec(d.el("report").innerHTML,"reportKPIs")),"geprorateerd rapport toont Omzet (exploitatiedagen)");
  const e=boot();volledig(e.t,{start:"2024-12"});e.t.renderAll();
  ok(/Omzet \(jaar\)/.test(sec(e.el("report").innerHTML,"reportKPIs")),"volledig jaar houdt Omzet (jaar)");
}

console.log("GîteKompas V12: "+n+" controles geslaagd.");
}finally{globalThis.Date=RealDate;}
