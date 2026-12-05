// Regressietests V16 (pakket 4: de controlelijsten): een controlelijst (ZFRR, btw q2 en q3, afschrijving) is zelf de invoer, met één opslagplaats
// (state.hulp.antw, zonder schema 5) en zonder Neem over. Voor ZFRR volgen zfrrVoorwaarden en zfrrDiensten direct uit de antwoorden; Weet ik niet
// is Nog onbekend en nooit gunstig; de zonebevestiging (zfrrOk) wordt nooit afgeleid. Links met rel=noopener, Verder lezen, Wis alleen met antwoorden.
// Draaien: node tests/v16.test.mjs (geen netwerk, geen afhankelijkheden). Verwachtingen zijn met de hand bepaald.
import fs from "node:fs";
const html=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
const config=fs.readFileSync(new URL("../peil-config.js",import.meta.url),"utf8");
const script=html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]));
const init='  load();\n  setTab("t1");\n  renderAll();';
if(!script.includes(init))throw Error("test hook missing");
const expose=script.replace(init,init+'\n  window.test={HULP,HULP_LIJSTEN,HULP_AFLEIDING,VERDER_LEZEN,LINK_ZFRR_AANWERVING,state,renderAll,applyInput,taxCompute,fiscalGate,zfrrBlokkade,zfrrAfleiding,zfrrAfleiden,hulpAntwoordZet,hulpWis,hulpUitkomst,hulpUitkomstHtml,hulpHtml,hulpOpslag,hulpWerk,besluitRegels,statusVan,clearLocation,resetMeldingen,save,SCHEMA};');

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
const Z=["z1","z2","z3","z4","z5","z6","z7"];
const zet=(t,o)=>{t.hulpWis("zfrr");Object.entries(o).forEach(([q,v])=>t.hulpAntwoordZet("zfrr",q,v));};
// Volledig bevestigd profiel (klok 2026), startmaand 2024-12 binnen het ZFRR-tijdvak, zone bevestigd.
const volledig=t=>{
  t.applyInput("context","soort","meuble");t.applyInput("context","classificatie","geclassificeerd");
  Object.assign(t.state.context,{residentie:"fr",sociaal:"fr",start:"2024-12",adres:"test",confirmedAddress:"test",commune:"test",insee:"12345"});
  Object.assign(t.state.project,{confirmed:"yes",eigenGebruik:0,unitCount:1});
  Object.assign(t.state.financials,{confirmed:"yes",opexEnergie:1000});
  Object.assign(t.state.marketing,{confirmed:"yes",avgPrice:100,occMid:40,occLow:20,occHigh:60,shareAirbnb:100,shareBooking:0,shareDirect:0,feeAirbnb:10,blockDays:0});
  Object.assign(t.state.tax,{omzetBron:"mid",regime:"reel",omzetVorig:10000,householdScope:"yes",socialMode:"patrimoine",startjaar:"nee",btwBasis:"excl",zfrrOk:"yes"});
};

try{
zetJaar(2026);

// 1. Eén opslagplaats per lijstvraag: state.hulp.antw, geen tweede veld, geen schema 5, geen Gebruik dit bij een lijst.
{
  const {t,store}=boot();
  ok(JSON.stringify(t.HULP_LIJSTEN)==='["zfrr","btw","afschr"]',"de controlelijsten zijn zfrr, btw en afschr");
  ok(t.SCHEMA===4&&!Object.hasOwn(t.state,"checks"),"schema blijft 4 en er is geen tweede opslag (geen state.checks)");
  const vragen=[["zfrr",Z.concat("d1")],["btw",["q2","q3"]],["afschr",["q1","q2","q3"]]];
  vragen.forEach(([id,qs])=>ok(JSON.stringify(t.HULP[id].vragen.map(q=>q.id))===JSON.stringify(qs),"vragen van "+id+": "+qs.join(",")));
  volledig(t);
  for(const [id,qs] of vragen)for(const q of qs){
    const sleutel=id+"."+q;
    t.hulpWis(id);t.hulpAntwoordZet(id,q,"nee");
    ok(t.state.hulp.antw[sleutel]==="nee"&&t.hulpOpslag(id)===t.state.hulp.antw,sleutel+": één opslagplaats, state.hulp.antw");
    ok(!Object.hasOwn(t.hulpWerk,sleutel),sleutel+": niet ook in het geheugen van de keuzehulpen");
    // Het antwoord staat na opslaan op precies één plek in de opgeslagen toestand.
    t.save();const opgeslagen=JSON.parse(store.gitekompas_v1);
    const plekken=JSON.stringify(opgeslagen).split('"'+sleutel+'"').length-1;
    ok(plekken===1,sleutel+": precies één plek in de opgeslagen toestand ("+plekken+")");
    t.hulpWis(id);
  }
  // Geen knop Gebruik dit bij een controlelijst; de uitkomsten hebben geen doorgifte.
  ["zfrr","btw","afschr"].forEach(id=>Object.values(t.HULP[id].uitkomsten).forEach((u,i)=>ok(u.doorgifte.length===0,id+": uitkomst "+i+" heeft geen doorgifte (geen Neem over)")));
  zet(t,Object.fromEntries(Z.concat("d1").map(q=>[q,"ja"])));
  hasNot(t.hulpUitkomstHtml("zfrr"),'data-hulp-act="gebruik"',"zfrr: geen knop Gebruik dit");
  hasNot(t.hulpHtml("zfrr"),"Gebruik dit","zfrr: de tekst noemt geen Gebruik dit");
  hasNot(t.hulpHtml("zfrr"),"Neem over","zfrr: de tekst noemt geen Neem over");
}

// 2. Afleiding ZFRR: alle negen combinaties Ja/Nee/Weet ik niet voor twee voorwaarden (z1 en z2), de rest Ja en diensten Ja. Met de hand bepaald:
//    een Nee geeft no (ook naast Weet ik niet), anders een Weet ik niet unknown, anders (Ja, Ja) yes.
{
  const {t}=boot();volledig(t);
  const J="ja",N="nee",W="weet_niet";
  const tabel=[[J,J,"yes"],[J,N,"no"],[J,W,"unknown"],[N,J,"no"],[N,N,"no"],[N,W,"no"],[W,J,"unknown"],[W,N,"no"],[W,W,"unknown"]];
  for(const [a,b,v] of tabel){
    const o=Object.fromEntries(Z.map(q=>[q,"ja"]));o.z1=a;o.z2=b;o.d1="ja";zet(t,o);
    ok(t.state.tax.zfrrVoorwaarden===v,"z1="+a+", z2="+b+": voorwaarden "+v+" (is "+t.state.tax.zfrrVoorwaarden+")");
    ok(t.state.tax.zfrrConfirmedV2===(v==="yes"),"zfrrConfirmedV2 volgt: "+a+","+b);
    ok(t.state.tax.zfrrDiensten==="yes","d1 Ja geeft diensten yes: "+a+","+b);
    const st=t.statusVan("tax.zfrrVoorwaarden");
    ok(v==="unknown"?st==="onbekend":st==="bevestigd","status bij "+a+","+b+": "+(v==="unknown"?"Nog onbekend":"Door gebruiker bevestigd"));
    // Nooit gunstig: alleen bij yes (met zone, diensten en periode) is er een vrijstelling.
    ok(v==="yes"?(t.zfrrBlokkade()===null&&t.taxCompute().zP>0):(t.zfrrBlokkade()==="voorwaarden"&&t.taxCompute().zP===0),"vrijstelling alleen bij yes: "+a+","+b);
  }
  // Met de overige voorwaarden onbeantwoord is alleen een Nee beslissend; nooit yes.
  for(const [a,b] of tabel.map(r=>[r[0],r[1]])){
    zet(t,{z1:a,z2:b});
    const v=(a===N||b===N)?"no":"unknown";
    ok(t.state.tax.zfrrVoorwaarden===v&&t.zfrrBlokkade()==="voorwaarden"&&t.taxCompute().zP===0,"alleen z1="+a+", z2="+b+": "+v+", geen vrijstelling");
  }
  // Diensten: Ja yes; Nee no (Door gebruiker bevestigd); Weet ik niet no met Nog onbekend; onbeantwoord no zonder status. Nooit gunstig bij unknown.
  const alleJa=Object.fromEntries(Z.map(q=>[q,"ja"]));
  zet(t,{...alleJa,d1:"nee"});ok(t.state.tax.zfrrDiensten==="no"&&t.statusVan("tax.zfrrDiensten")==="bevestigd"&&t.zfrrBlokkade()==="diensten","d1 Nee: diensten no, geen vrijstelling");
  zet(t,{...alleJa,d1:"weet_niet"});ok(t.state.tax.zfrrDiensten==="no"&&t.statusVan("tax.zfrrDiensten")==="onbekend"&&t.zfrrBlokkade()==="diensten"&&t.taxCompute().zP===0,"d1 Weet ik niet: diensten no met Nog onbekend, geen vrijstelling");
  zet(t,alleJa);ok(t.state.tax.zfrrDiensten==="no"&&!Object.hasOwn(t.state.hulp.status,"tax.zfrrDiensten")&&t.zfrrBlokkade()==="diensten","d1 onbeantwoord: diensten no, geen vrijstelling");
  // De zone is een eigen bevestiging: zonder zfrrOk nooit een vrijstelling, en de lijst zet zfrrOk nooit.
  t.state.tax.zfrrOk="no";zet(t,{...alleJa,d1:"ja"});
  ok(t.state.tax.zfrrOk==="no"&&t.zfrrBlokkade()==="zone"&&t.taxCompute().zP===0,"alle antwoorden Ja: zfrrOk blijft Nee en er is geen vrijstelling");
  // Terug naar de beginstand na Wis mijn antwoorden.
  t.hulpWis("zfrr");ok(t.state.tax.zfrrVoorwaarden==="unknown"&&t.state.tax.zfrrDiensten==="no"&&t.state.tax.zfrrConfirmedV2===false&&!Object.hasOwn(t.state.hulp.status,"tax.zfrrVoorwaarden"),"Wis mijn antwoorden: terug naar Nog onbekend");
}

// 3. Wijziging elders: alleen de betrokken antwoorden worden gewist (met melding); de velden volgen uit wat er nog staat.
{
  const {t,el}=boot();volledig(t);
  const alleJa=Object.fromEntries(Z.concat("d1").map(q=>[q,"ja"]));
  zet(t,alleJa);ok(t.state.tax.zfrrVoorwaarden==="yes","vooraf: yes");
  t.applyInput("context","start","2025-02");
  ok(t.state.hulp.antw["zfrr.z2"]===undefined&&t.state.hulp.antw["zfrr.z1"]==="ja"&&t.state.hulp.antw["zfrr.z3"]==="ja","andere startmaand wist alleen z2 (oprichtingsperiode)");
  ok(t.state.tax.zfrrVoorwaarden==="unknown"&&t.state.tax.zfrrConfirmedV2===false&&t.zfrrBlokkade()==="voorwaarden","en de voorwaarden zijn weer Nog onbekend");
  t.renderAll();has(el("resetZfrr").innerHTML,"de oprichtingsperiode","melding noemt wat is gewist");has(el("resetZfrr").innerHTML,"Naar de controlelijst","melding heeft een knop naar de lijst");
  zet(t,alleJa);t.state.tax.zfrrOk="yes";
  t.clearLocation("adres");
  ok(t.state.hulp.antw["zfrr.z1"]===undefined&&t.state.hulp.antw["zfrr.z4"]===undefined&&t.state.hulp.antw["zfrr.z5"]==="ja","andere locatie wist z1 en z4 (zone en vestiging)");
  ok(t.state.tax.zfrrOk==="no"&&t.state.tax.zfrrVoorwaarden==="unknown","en de zonebevestiging en voorwaarden zijn teruggezet");
  // Een Nee blijft staan (Nee gaat voor Weet ik niet), ook als een ander antwoord wordt gewist.
  zet(t,{...alleJa,z5:"nee"});t.applyInput("context","start","2025-03");
  ok(t.state.tax.zfrrVoorwaarden==="no","een Nee op een voorwaarde die niet wordt gewist blijft no");
}

// 4. Migratie en laden: schema 3 met afwijkende ZFRR-antwoorden. Antwoorden blijven bewaard, het veld en de bedragen blijven gelijk, met melding en knop.
{
  const basis={schema:3,context:{residentie:"fr",sociaal:"fr",soort:"meuble",classificatie:"geclassificeerd",activiteit:"meuble_classe",start:"2024-12",adres:"test",confirmedAddress:"test",commune:"test",insee:"12345"},
    project:{confirmed:"yes",eigenGebruik:0,unitCount:1},financials:{confirmed:"yes",opexEnergie:1000},
    marketing:{confirmed:"yes",avgPrice:100,occMid:40,occLow:20,occHigh:60,shareAirbnb:100,shareBooking:0,shareDirect:0,feeAirbnb:10,blockDays:0}};
  const taxOud=(extra)=>({omzetBron:"mid",regime:"reel",omzetVorig:10000,householdScope:"yes",socialMode:"patrimoine",startjaar:"nee",btwBasis:"excl",zfrrOk:"yes",...extra});
  const alleJa=Object.fromEntries(Z.concat("d1").map(q=>[q,"ja"]));
  const antw=Object.fromEntries(Object.entries(alleJa).map(([q,v])=>["zfrr."+q,v]).concat([["afschr.q1","ja"],["btw.q2","nee"]]));
  const hulp={antw,status:{},notitie:{},modus:"auto"};
  // a. De antwoorden zeggen yes, het opgeslagen veld zegt unknown: het veld blijft, geen vrijstelling, melding met knop.
  const raw=JSON.stringify({...basis,tax:taxOud({zfrrVoorwaarden:"unknown",zfrrDiensten:"no"}),hulp});
  const {t,el,store}=boot(raw);
  ok(store.gitekompas_v1_schema3===raw,"kopie van de schema 3-toestand blijft bewaard");
  ok(Object.keys(antw).every(k=>t.state.hulp.antw[k]===antw[k]),"alle bestaande antwoorden van de controlelijsten blijven bewaard");
  ok(t.state.tax.zfrrVoorwaarden==="unknown"&&t.state.tax.zfrrDiensten==="no"&&t.state.tax.zfrrConfirmedV2===false,"het opgeslagen veld is niet herschreven");
  ok(t.zfrrBlokkade()==="voorwaarden"&&t.taxCompute().zP===0,"de bedragen blijven gelijk: geen vrijstelling");
  ok(t.resetMeldingen.zfrrVoorwaarden&&t.resetMeldingen.zfrrVoorwaarden.afwijking===true,"afwijking vastgesteld");
  t.renderAll();
  ok(el("resetZfrr").style.display==="block","de melding is zichtbaar");
  has(el("resetZfrr").innerHTML,"Gebruik de controlelijst","knop Gebruik de controlelijst");has(el("resetZfrr").innerHTML,"er is niets overschreven","de melding zegt dat niets is overschreven");
  // De knop: de afleiding wordt toegepast, de melding verdwijnt.
  t.zfrrAfleiden();t.renderAll();
  ok(t.state.tax.zfrrVoorwaarden==="yes"&&t.state.tax.zfrrDiensten==="yes"&&t.zfrrBlokkade()===null&&el("resetZfrr").style.display==="none","Gebruik de controlelijst: yes en yes, melding weg");
  // b. Opgeslagen yes zonder antwoorden: het veld blijft (bedragen gelijk) met melding; alleen op klik terug naar Nog onbekend.
  const {t:b}=boot(JSON.stringify({...basis,tax:taxOud({zfrrVoorwaarden:"yes",zfrrDiensten:"yes",zfrrConfirmedV2:true}),hulp:{antw:{},status:{},notitie:{},modus:"auto"}}));
  ok(b.state.tax.zfrrVoorwaarden==="yes"&&b.zfrrBlokkade()===null&&b.taxCompute().zP>0,"opgeslagen yes zonder antwoorden: bedragen blijven gelijk");
  ok(b.resetMeldingen.zfrrVoorwaarden&&b.resetMeldingen.zfrrVoorwaarden.afwijking===true,"en er is een melding");
  b.zfrrAfleiden();ok(b.state.tax.zfrrVoorwaarden==="unknown"&&b.zfrrBlokkade()==="voorwaarden","op klik: terug naar Nog onbekend (nooit stil gunstig)");
  // c. Gelijke antwoorden en veld: geen melding. Een oude toestand zonder zfrr-antwoorden en met standaardwaarden: geen melding.
  const {t:c}=boot(JSON.stringify({...basis,tax:taxOud({zfrrVoorwaarden:"yes",zfrrDiensten:"yes",zfrrConfirmedV2:true}),hulp}));
  ok(!c.resetMeldingen.zfrrVoorwaarden&&c.state.tax.zfrrVoorwaarden==="yes","antwoorden en veld gelijk: geen melding");
  const {t:d}=boot(JSON.stringify({...basis,tax:taxOud({}),hulp:{antw:{"afschr.q1":"ja"},status:{},notitie:{},modus:"auto"}}));
  ok(!d.resetMeldingen.zfrrVoorwaarden,"zonder zfrr-antwoorden en met de standaardwaarden: geen melding");
  // d. Opslaan en weer laden: antwoorden en afgeleide velden komen terug zonder melding.
  const e=boot();volledig(e.t);zet(e.t,alleJa);e.t.renderAll();
  const f=boot(e.store.gitekompas_v1).t;
  ok(f.state.hulp.antw["zfrr.z1"]==="ja"&&f.state.tax.zfrrVoorwaarden==="yes"&&!f.resetMeldingen.zfrrVoorwaarden,"opslaan en laden: antwoorden en velden blijven gelijk, geen melding");
  // e. Kwaadaardige of ongeldige antwoorden worden genegeerd.
  const g=boot(JSON.stringify({...basis,tax:taxOud({}),hulp:{antw:{"zfrr.z1":"misschien","zfrr.z9":"ja","__proto__":"ja","btw.q2":"ja"},status:{},notitie:{},modus:"auto"}})).t;
  ok(g.state.hulp.antw["zfrr.z1"]===undefined&&g.state.hulp.antw["zfrr.z9"]===undefined&&g.state.hulp.antw["btw.q2"]==="ja","onbekende vraag en ongeldige waarde genegeerd, geldig antwoord geladen");
}

// 5. Btw q2/q3 en afschrijving: de antwoorden geven alleen uitleg en signalen; nooit een percentage of standaardwaarde; geen bedrag verandert.
{
  const {t}=boot();volledig(t);
  const som=()=>JSON.stringify([t.taxCompute().chosenBase,t.taxCompute().chosen,t.taxCompute().zP,t.fiscalGate().ok]);
  const voor=som(), dep=t.state.tax.depPct;
  t.hulpAntwoordZet("afschr","q1","ja");t.hulpAntwoordZet("afschr","q2","ja");t.hulpAntwoordZet("afschr","q3","ja");
  t.hulpAntwoordZet("btw","q2","ja");t.hulpAntwoordZet("btw","q3","ja");t.renderAll();
  ok(som()===voor&&t.state.tax.depPct===dep,"alle antwoorden Ja: bedragen en depPct ongewijzigd");
  ok(Number(t.state.tax.depPct||0)===0&&t.statusVan("tax.depPct")!=="bevestigd","depPct blijft een eigen leeg veld, geen standaardwaarde");
  const besl=t.besluitRegels().find(r=>r.id==="afschr");ok(besl.status==="onbekend","afschrijving blijft Nog onbekend zolang het veld leeg is");
  const afUit=t.hulpUitkomst("afschr");ok(afUit.key==="compleet"&&afUit.doorgifte.length===0&&!/\d\s?%|procent van/.test(afUit.tekst),"uitkomst afschrijving noemt geen percentage en schrijft niets");
  const btwUit=t.hulpUitkomst("btw");ok(btwUit.key==="para"&&btwUit.status==="aanname","btw q2 en q3 Ja geeft een signaal (aanname), geen bedrag");
  t.hulpAntwoordZet("btw","q2","weet_niet");ok(t.hulpUitkomst("btw").key==="para_open"&&t.hulpUitkomst("btw").status==="onbekend","btw Weet ik niet is Nog onbekend");
  t.hulpAntwoordZet("btw","q2","nee");t.hulpAntwoordZet("btw","q3","weet_niet");ok(t.hulpUitkomst("btw").key==="para_nee","btw: Nee gaat voor Weet ik niet");
}

// 6. Wis mijn antwoorden alleen als er antwoorden zijn.
{
  const {t}=boot();volledig(t);
  for(const id of ["btw","afschr","zfrr"]){
    t.hulpWis(id);
    hasNot(t.hulpUitkomstHtml(id),'data-hulp-act="wis"',id+": zonder antwoorden geen knop Wis mijn antwoorden");
  }
  t.hulpAntwoordZet("btw","q2","ja");has(t.hulpUitkomstHtml("btw"),'data-hulp-act="wis"',"btw: met een antwoord wel een knop Wis mijn antwoorden");
  t.hulpAntwoordZet("afschr","q1","nee");has(t.hulpUitkomstHtml("afschr"),'data-hulp-act="wis"',"afschr: met een antwoord wel een knop");
  t.hulpAntwoordZet("zfrr","z1","ja");has(t.hulpUitkomstHtml("zfrr"),'data-hulp-act="wis"',"zfrr: met een antwoord wel een knop");
  t.hulpWis("btw");hasNot(t.hulpUitkomstHtml("btw"),'data-hulp-act="wis"',"btw: na wissen weer geen knop");
  // Een keuzehulp bij één veld: de knop hangt aan de antwoorden in het geheugen.
  t.state.context.soort="";t.hulpWerk["a.q1"]="ja";has(t.hulpUitkomstHtml("a"),'data-hulp-act="wis"',"keuzehulp A: met een antwoord wel een knop");
  delete t.hulpWerk["a.q1"];hasNot(t.hulpUitkomstHtml("a")||"",'data-hulp-act="wis"',"keuzehulp A: zonder antwoord geen knop");
}

// 7. Links: elke link naar Infofrankrijk heeft rel=noopener en target=_blank; geen tekst of cijfers uit de artikelen in de tool.
{
  const {t,el}=boot();
  const ZURL="https://infofrankrijk.com/belastingvoordelen-voor-ondernemers-in-franse-plattelandszones-zfrr/", SURL="https://infofrankrijk.com/gite-beginnen-in-frankrijk/";
  ok(t.LINK_ZFRR_AANWERVING.url===ZURL&&t.LINK_ZFRR_AANWERVING.titel==="Artikel over de sociale vrijstelling bij aanwerving","link ZFRR: url en titel");
  ok(Array.isArray(t.VERDER_LEZEN)&&t.VERDER_LEZEN.length===1&&t.VERDER_LEZEN[0].url===SURL&&typeof t.VERDER_LEZEN[0].titel==="string"&&Object.keys(t.VERDER_LEZEN[0]).sort().join()==="titel,url","VERDER_LEZEN is een lijst van {titel,url} met het artikel over beginnen");
  const zh=t.hulpHtml("zfrr");
  const a=zh.match(/<a [^>]*>/g)||[];
  ok(a.length===1&&a[0].includes('href="'+ZURL+'"')&&a[0].includes('rel="noopener"')&&a[0].includes('target="_blank"')&&a[0].includes('title="Artikel over de sociale vrijstelling bij aanwerving"'),"ZFRR-lijst: één link met rel=noopener, target=_blank en titel");
  has(zh,"Let op, twee regelingen","regel Let op, twee regelingen");has(zh,"GîteKompas rekent de belastingvrijstelling op winst","uitleg: de tool rekent de belastingvrijstelling op winst");
  has(zh,"sociale vrijstelling van werkgeverslasten bij aanwerving is een andere regeling","uitleg: de sociale vrijstelling is een andere regeling");
  has(zh,"opent in een nieuw tabblad","schermlezertekst bij de link");
  has(el("verderLezen").innerHTML,'href="'+SURL+'"',"Verder lezen bij stap 2 linkt naar het artikel over beginnen");
  has(el("verderLezen").innerHTML,'rel="noopener"',"Verder lezen: rel=noopener");has(el("verderLezen").innerHTML,'target="_blank"',"Verder lezen: nieuw tabblad");
  // Stap 2 bevat Verder lezen; elke externe infofrankrijk-link in de pagina heeft rel=noopener.
  const sectie2=html.slice(html.indexOf('<section id="stap-2"'),html.indexOf('<section id="stap-3"'));
  ok(sectie2.includes('id="verderLezen"'),"Verder lezen staat in stap 2");
  const alle=[...html.matchAll(/<a\s[^>]*href="https:\/\/infofrankrijk\.com[^>]*>/g)].map(m=>m[0]);
  ok(alle.every(x=>x.includes('rel="noopener"')),"elke statische link naar infofrankrijk.com heeft rel=noopener");
  // In de script-tekst staan de twee adressen precies één keer (geen tweede kopie in de tekst).
  ok(script.split(ZURL).length===2&&script.split(SURL).length===2,"elk adres staat één keer in de code");
  // Er komen geen netwerkverzoeken bij: het privacyregel noemt nog steeds alleen geopf en DILA.
  has(html,"data.geopf.fr","privacytekst ongewijzigd");
}

// 8. Begeleiding uit: de ZFRR-controlelijst blijft (zij is de invoer), alle andere hulpen verdwijnen; niets wordt gewist.
{
  const {t,el}=boot();volledig(t);
  zet(t,Object.fromEntries(Z.concat("d1").map(q=>[q,"ja"])));
  t.state.hulp.modus="uit";t.renderAll();
  ok(/<details/.test(el("hulp-zfrr").innerHTML)&&!/<details/.test(el("hulp-btw").innerHTML)&&!/<details/.test(el("hulp-afschr").innerHTML)&&!/<details/.test(el("hulp-c").innerHTML),"begeleiding uit: alleen de ZFRR-lijst blijft");
  ok(t.state.hulp.antw["zfrr.z1"]==="ja"&&t.state.tax.zfrrVoorwaarden==="yes","niets gewist");
  hasNot(el("hulp-zfrr").innerHTML,"data-hulp-act=\"gebruik\"","geen Gebruik dit");
  // De afgeleide weergave staat er en noemt dat de zone apart wordt bevestigd.
  has(el("zfrrAfleiding").innerHTML,"alle voorwaarden vervuld","weergave van wat de lijst doorgeeft");has(el("zfrrAfleiding").innerHTML,"officiële simulator","zone apart bevestigen");
  // Open beslissing ZFRR: de hulp telt als invoer, ook bij begeleiding uit.
  t.hulpWis("zfrr");t.renderAll();
  has(el("zfrrAfleiding").innerHTML,"Nog onbekend","beginstand: Nog onbekend");
}

// 9. De afgeleide velden zijn verborgen en uitgeschakeld: geen tweede invoerplek.
{
  const blok=html.slice(html.indexOf('<div id="zfrrAfleiding"'),html.indexOf('id="zfrrNote"'));
  ok(/<div hidden aria-hidden="true">/.test(blok)&&/<select id="zfrrVoorwaarden" disabled/.test(blok)&&/<select id="zfrrDiensten" disabled/.test(blok),"zfrrVoorwaarden en zfrrDiensten staan verborgen en uitgeschakeld in de HTML");
  ok(/\$\("zfrrDiensten"\)\.disabled = true;/.test(script)&&/\$\("zfrrVoorwaarden"\)\.disabled = true;/.test(script),"de code schakelt ze nooit in");
}

console.log("GîteKompas V16: "+n+" controles geslaagd.");
}finally{globalThis.Date=RealDate}
