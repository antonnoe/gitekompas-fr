// Regressietests V17 (pakket 5): het dossier (stap 7). dossierHtml en dossierTekst zijn pure weergaven van één dossierModel.
// Draaien: node tests/v17.test.mjs (geen netwerk, geen afhankelijkheden).
import fs from "node:fs";
const html=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
const config=fs.readFileSync(new URL("../peil-config.js",import.meta.url),"utf8");
const script=html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]));
const init='  load();\n  setTab("t1");\n  renderAll();';
if(!script.includes(init))throw Error("test hook missing");
const expose=script.replace(init,init+'\n  window.test={state,renderAll,applyInput,fiscalGate,besluitRegels,besluitOpen,dossierModel,dossierHtml,dossierTekst,dossierKopieer,mdEsc,STATUS,taxCompute};');
const RealDate=Date;
const zetJaar=y=>{globalThis.Date=class extends RealDate{constructor(...a){a.length?super(...a):super(RealDate.UTC(y,5,1))}static now(){return RealDate.UTC(y,5,1)}}};
function boot(stored){
  const win={};new Function("window",config)(win);
  const elements=new Map();
  const make=()=>({value:"",innerHTML:"",textContent:"",className:"",hidden:false,style:{},classList:{add(){},remove(){}},addEventListener(){},setAttribute(){},appendChild(){},focus(){},select(){}});
  const doc={getElementById:id=>{if(!ids.has(id))throw Error("DOM id missing "+id);if(!elements.has(id))elements.set(id,make());return elements.get(id)},querySelectorAll:()=>[],createElement:()=>make()};
  const store={};if(stored!==undefined)store.gitekompas_v1=JSON.stringify(stored);
  const ls={getItem:k=>Object.hasOwn(store,k)?store[k]:null,setItem(k,v){store[k]=v},removeItem(k){delete store[k]}};
  new Function("window","document","localStorage",expose)(win,doc,ls);
  return {t:win.test,el:id=>elements.get(id)};
}
let n=0;const ok=(v,m)=>{n++;if(!v)throw Error("FOUT: "+m)};
const has=(s,x,m)=>ok(String(s).includes(x),m+" (mist: "+x+")");
const sec=(h,id)=>{const a=h.indexOf('id="'+id+'"'),b=h.indexOf('<!--/'+id+'-->');if(a<0||b<a)throw Error("sectie ontbreekt: "+id);return h.slice(a,b);};
const ent=s=>s.replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&#039;/g,"'").replace(/&amp;/g,"&");
const plat=h=>ent(h.replace(/<[^>]*>/g," ").replace(/\s+/g," "));
const mdPlat=m=>m.replace(/\\(.)/g,"$1");
const bedragen=s=>(s.match(/€ -?[\d.]+/g)||[]).sort();
const srt=a=>JSON.stringify([...a].sort());

let seed=17;const rnd=k=>{seed=(seed*1103515245+12345)&0x7fffffff;return seed%k;};
const kies=a=>a[rnd(a.length)];
const volledig=(t,o={})=>{
  const {soort="meuble",klas="geclassificeerd",regime="reel",start="2024-12"}=o;
  t.applyInput("context","soort",soort);if(soort==="meuble")t.applyInput("context","classificatie",klas);
  Object.assign(t.state.context,{residentie:"fr",sociaal:"fr",start,adres:"test",confirmedAddress:"test",commune:"test",insee:"12345"});
  Object.assign(t.state.project,{confirmed:"yes",eigenGebruik:0,unitCount:1});
  Object.assign(t.state.financials,{confirmed:"yes",opexEnergie:1000});
  Object.assign(t.state.marketing,{confirmed:"yes",avgPrice:100,occMid:40,occLow:20,occHigh:60,shareAirbnb:100,shareBooking:0,shareDirect:0,feeAirbnb:10,blockDays:0});
  Object.assign(t.state.tax,{omzetBron:"mid",regime,omzetVorig:10000,householdScope:"yes",socialMode:"patrimoine",startjaar:"nee",btwBasis:"excl"});
};
const profiel=(i)=>{
  const {t,el}=boot();
  if(i%3!==2)volledig(t,{soort:kies(["meuble","cdh","own_home"]),klas:kies(["geclassificeerd","geen","voorgenomen","nog_niet"]),regime:kies(["advise","micro","reel"]),start:i<8?"2024-12":kies(["2024-12","2026-09","2027-02"])});
  const P=[["context","residentie",["","fr","non","unknown"]],["context","sociaal",["","fr","eea","unknown"]],["tax","status",["lmnp","lmp"]],["tax","socialMode",["","patrimoine","micro","other"]],["tax","zfrrOk",["no","yes"]],["tax","zfrrDiensten",["no","yes"]],["tax","btwBasis",["excl","incl"]],["tax","depPct",[0,0,2,5]],["marketing","prijsBron",["","eigen_historie","aanname"]]];
  if(i>=8)P.forEach(([r,k,v])=>{if(rnd(3)>0)t.applyInput(r,k,kies(v));});
  if(i>=8&&rnd(2))t.state.hulp.status={};
  if(rnd(3)===0)t.state.financials.opexStatus.opexEnergie="onbekend";
  if(rnd(4)===0)t.state.tax.startjaar=kies(["nee","start","na"]);
  t.renderAll();
  return {t,el};
};

try{
zetJaar(2026);

// 1. Dertig profielen: HTML en tekst komen uit één model en tonen dezelfde beslissingen, bedragen, statussen, open punten en bronnen.
let gesloten=0,open=0;
for(let i=0;i<30;i++){
  const {t}=profiel(i);
  const m=t.dossierModel(), h=t.dossierHtml(m), md=t.dossierTekst(m), ht=plat(h), mt=mdPlat(md);
  ok(h===t.dossierHtml()&&md===t.dossierTekst(),"profiel "+i+": weergaven zijn deterministisch");
  // bedragen
  ok(srt(bedragen(ht))===srt(bedragen(mt)),"profiel "+i+": dezelfde bedragen in scherm en tekst");
  // statuslabels (aantal per label)
  for(const [code,lab] of Object.entries(t.STATUS)){
    const a=(h.match(new RegExp('class="status s-'+code+'"','g'))||[]).length;
    const b=(md.match(new RegExp("(?<!\\\\)\\["+lab+"\\]","g"))||[]).length;
    ok(a===b,"profiel "+i+": label "+lab+" "+a+" tegen "+b);
  }
  // beslissingen met status
  const regels=t.besluitRegels();
  const bes=sec(h,"reportBesluit");
  regels.forEach(r=>{
    ok(bes.includes('data-besluit="'+r.id+'" data-status="'+r.status+'"'),"profiel "+i+": "+r.id+" met status in het scherm");
    has(md,"- **"+t.mdEsc(r.naam)+"** ["+t.STATUS[r.status]+"]","profiel "+i+": "+r.id+" met status in de tekst");
  });
  // open punten
  const op=t.besluitOpen(regels);
  open+=op.length;
  if(op.length){
    has(sec(h,"dossierWaar"),"Er "+(op.length===1?"is":"zijn")+" nog "+op.length,"profiel "+i+": aantal open beslissingen");
    op.forEach(r=>{has(sec(h,"dossierWaar"),'data-ga-stap="'+r.stap+'"',"link naar de stap");has(sec(md.length?h:h,"dossierWaar"),r.naam.replace(/&/g,"&amp;").replace(/'/g,"&#039;"),"open punt in het scherm");has(mt,r.naam+" ["+t.STATUS[r.status]+"] (stap "+r.stap,"open punt in de tekst");});
  }else has(ht,"Er zijn geen open beslissingen","geen open beslissingen gemeld");
  // bronnen: elke bron één keer, in beide
  const bronnen=m.groepen.find(g=>g.id==="dossierBronnen").blokken[0].items.map(x=>x.tekst);
  ok(new Set(bronnen).size===bronnen.length&&bronnen.length>3,"profiel "+i+": bronnen ontdubbeld");
  bronnen.forEach(b=>{has(ht,b,"bron in het scherm");has(mt,b,"bron in de tekst");});
  // vaste inhoud
  for(const x of ["GîteKompas – Van eerste idee tot succesvolle exploitatie","Datum van opmaak","Stand van Peil","6 december 2026","Zo lees je dit dossier","Aannames en onzekerheden","Niet in de berekening","Compliance en vervolgstappen","Bronnen","Verder lezen","Over dit dossier","geen fiscaal of juridisch advies","Service-Public"]){has(ht,x,"profiel "+i+": scherm");has(mt,x,"profiel "+i+": tekst");}
  for(let s=1;s<=6;s++){has(ht,"Stap "+s+": ","stapkop "+s);has(mt,"## Stap "+s+": ","stapkop in tekst "+s);}
  for(const lab of Object.values(t.STATUS)){has(ht,lab,"legenda");has(mt,"["+lab+"]","legenda in tekst");}
  has(mt,"[Gîte beginnen in Frankrijk](https://infofrankrijk.com/gite-beginnen-in-frankrijk/)","verder lezen in tekst");
  has(h,'rel="noopener"',"externe links met rel=noopener");
  ok(!/<a [^>]*target="_blank"(?![^>]*rel="noopener")/.test(h),"profiel "+i+": elke externe link heeft rel=noopener");
  // geen lange streepjes buiten de titel, geen ruwe waarden, geen afgeleid voordeel
  ok(!/[—–]/.test(ht.replace("GîteKompas – Van eerste idee tot succesvolle exploitatie","")),"profiel "+i+": geen lange streepjes");
  ok(!/\b(undefined|NaN|\[object|null)\b/.test(ht),"profiel "+i+": geen ruwe waarden");
  ok(!/voordeel|besparing|bespaar/i.test(ht),"profiel "+i+": geen afgeleid voordeel");
  // kopstructuur: geen niveau overgeslagen, tabellen met caption en th scope
  const lv=[...h.matchAll(/<h([1-6])[ >]/g)].map(x=>Number(x[1]));
  ok(lv[0]===2&&lv.every((x,j)=>j===0||x<=lv[j-1]+1),"profiel "+i+": koppenhiërarchie zonder sprong");
  const tabs=h.match(/<table[\s\S]*?<\/table>/g)||[];
  ok(tabs.every(x=>/<caption>/.test(x)&&/<th scope="col"/.test(x)&&/<th scope="row"/.test(x)&&/<tbody><tr>/.test(x)),"profiel "+i+": tabellen met caption en th scope en minstens één rij");
  // poort dicht: nergens een fiscaal of sociaal bedrag
  if(!t.fiscalGate().ok){
    gesloten++;
    const fisc=/^(\| )?(\*\*)?(Micro-BIC belastbare basis|Régime réel basis|Belastbare basis \(gekozen\)|Belastbare grondslag|Sociale lasten \(indicatief\)|Minimumheffing|Belastbare basis)|Prélèvements sociaux \(indicatief\): €|Cotisations \(indicatief\): €|minimumheffing \(art\. 197 A CGI\): €|Berekende sociale heffing/;
    mt.split("\n").filter(l=>fisc.test(l.replace(/^- (\*\*)?/,""))).forEach(l=>ok(!/€/.test(l),"profiel "+i+": poort dicht maar bedrag: "+l));
    has(sec(h,"reportKPIs").replace(/<[^>]*>/g,""),"Belastbare basis (gekozen)Niet vastgesteld","kerncijfer Niet vastgesteld");
    has(mt,"Niet vastgesteld","reden in de tekst");
    ok(!/€[^|\n]*\|\s*$/.test(mt.split("\n").filter(l=>/^\| (Belastbare grondslag|Sociale lasten)/.test(l)).join("\n")),"vergelijking zonder bedrag bij dichte poort");
  }
}
ok(gesloten>=5&&gesloten<=29,"de profielen dekken open en dichte poort ("+gesloten+" dicht)");
ok(open>=10,"de profielen hebben open beslissingen");

// 2. Het dossier is een pure weergave: een wijziging in het model verandert beide weergaven.
{
  const {t}=profiel(0);const m=t.dossierModel();
  m.groepen.push({t:"groep",id:"proef",kop:"Proefkop",niveau:3,blokken:[{t:"p",tekst:"Proefzin € 123"}]});
  has(t.dossierHtml(m),"Proefzin € 123","HTML volgt het model");has(t.dossierTekst(m),"Proefzin € 123","tekst volgt het model");
}

// 3. XSS en markdown: kwaadaardige invoer is overal onschadelijk.
{
  const P='<img src=x onerror=alert(1)>"\'&<script>x</script>';
  const {t}=boot();volledig(t);
  t.state.project.strategieNote=P+"\n# kop\n- lijst";t.state.context.adres=P;t.state.context.commune=P;t.state.hulp.notitie["marketing.prijsBron"]=P;t.state.hulp.eerder["context.soort"]=P;
  t.state.context.confirmedAddress=P;t.renderAll();
  const h=t.dossierHtml(), md=t.dossierTekst();
  ok(!/<img|<script/i.test(h)&&!/onerror=alert\(1\)>/.test(h.replace(/&lt;img[^&]*/g,"")),"HTML: geen ruwe tags uit invoer");
  ok(!/(^|[^\\])[<>]/.test(md.replace(/^> /gm,"").replace(/\]\(https:[^)]*\)/g,"]()")),"tekst: elk < en > uit invoer is geëscaped (alleen citaatmarkering blijft)");
  ok(!/^# kop/m.test(md)&&!/^- lijst/m.test(md),"tekst: invoer kan geen kop of lijst maken");
  has(md,"\\<img","tekst: < geëscaped");
  ok(t.mdEsc("a|b*c_d[e]`f")==="a\\|b\\*c\\_d\\[e\\]\\`f","mdEsc escapet speciale tekens");
  ok(t.mdEsc("# x")==="\\# x"&&t.mdEsc("- x")==="\\- x"&&t.mdEsc("1. x")==="\\1. x"&&t.mdEsc("a\nb")==="a b","mdEsc: beginteken en regeleinden");
}

// 4. Lege en halfgevulde toestand.
{
  const {t,el}=boot();
  const h=t.dossierHtml(), md=t.dossierTekst();
  has(h,"Voorlopig, onbevestigd","lege state: voorlopig");
  has(plat(h),"Deze stap is nog niet ingevuld","lege state: wat ontbreekt per stap");
  ok((plat(h).match(/Deze stap is nog niet ingevuld/g)||[]).length>=4,"lege state: stap 1 tot en met 6 zonder antwoorden zeggen dat ze leeg zijn");
  ok(!/€ 0\b/.test(plat(sec(h,"reportFin")+sec(h,"reportMkt")+sec(h,"reportTax"))),"lege state: geen nulbedragen in de cijfers");
  ok(!/<table[^>]*>\s*<caption>[^<]*<\/caption>\s*<thead>[^]*?<\/thead>\s*<tbody>\s*<\/tbody>/.test(h),"geen lege tabellen");
  ok(!/\b(undefined|NaN|\[object)\b/.test(h+md),"lege state: geen ruwe waarden");
  ok(el("report").innerHTML===h,"renderAll zet het dossier in #report");
  const half=boot();half.t.applyInput("context","residentie","non");half.t.renderAll();
  has(plat(half.t.dossierHtml()),"Niet-resident","halfgevuld: antwoord staat erin");
}

// 5. Kopieer als tekst: met klembord, met geweigerd klembord en zonder klembord.
{
  const {t,el}=boot();volledig(t);t.renderAll();
  let kopie=null;
  ok(await t.dossierKopieer({writeText:async x=>{kopie=x;}})===true&&kopie===t.dossierTekst(),"klembord: de tekst is precies de markdown van het dossier");
  has(el("kopieerMelding").textContent,"Gekopieerd","zichtbare melding Gekopieerd");ok(el("kopieerVal").hidden===true,"geen tekstvak bij gelukt kopiëren");
  ok(await t.dossierKopieer({writeText:async()=>{throw new Error("geweigerd");}})===false,"geweigerd klembord meldt mislukt");
  ok(el("kopieerVal").hidden===false&&el("kopieerTekst").value===t.dossierTekst(),"terugval: tekstvak met de markdown");
  has(el("kopieerMelding").textContent,"Kopieer de tekst hieronder","terugval: uitleg bij het tekstvak");
  el("kopieerVal").hidden=true;
  ok(await t.dossierKopieer(null)===false&&el("kopieerVal").hidden===false&&el("kopieerTekst").value.startsWith("# GîteKompas"),"zonder klembord (iframe, Node): terugval");
  has(html,'id="kopieerMelding" class="mini no-print" role="status" aria-live="polite"',"melding is een live-regio");
  has(html,'id="btnKopieer"',"knop Kopieer als tekst");
}

// 6. Print-CSS en markup: navigatie en knoppen verborgen, alleen het dossier.
{
  const css=html.match(/\/\* Print \*\/\s*@media print\{([\s\S]*?)\n    \}\n  <\/style>/)[1];
  has(css,"#nav, .bar, .no-print{display:none !important}","print verbergt navigatie, balk en no-print");
  has(css,".stap:not(#stap-7)","print toont alleen stap 7");
  has(css,"#stap-7 .stap-acties","print verbergt de knoppen van stap 7");
  const s7=html.slice(html.indexOf('<section id="stap-7"'));
  has(s7,'<h1 id="stap-7-kop" class="no-print"',"kop Dossier niet in de print");
  ok(/<div class="row stap-acties no-print">\s*<button class="btn btn-primary" type="button" id="btnPrint">Print \/ PDF<\/button>\s*<button class="btn" type="button" id="btnKopieer">/.test(s7),"knoppen Print en Kopieer staan in een no-print blok");
  ok(!/<(div|p|section)[^>]*no-print[^>]*id="report"/.test(s7)&&s7.includes('<article class="report-wrap dossier" id="report"'),"het dossier zelf is niet no-print");
  ok(!/Franse accountant\/notaris\.<\/div>\s*<div id="reportPeil"><\/div>/.test("")&&/Franse accountant\/notaris\.\s*<\/div>\s*<div id="reportPeil"><\/div>/.test(html),"disclaimer met Peil-stempelplek");
  ok(!/fetch\(|XMLHttpRequest/.test(script.slice(script.indexOf("function dossierModel"),script.indexOf("let dossierCache"))),"het dossier doet geen netwerkverzoeken");
}
}finally{globalThis.Date=RealDate;}
console.log("GîteKompas V17: "+n+" controles geslaagd.");
