// Regressietests V24: Opslaan in Mijn dossier (stap 7), de Peil-waarden die per plan meegaan, foutafhandeling en teksten over wat het apparaat verlaat.
// Draaien: node tests/v24.test.mjs (deel 1 zonder netwerk en zonder afhankelijkheden; deel 2 gebruikt Playwright met een nagebootst verzoek, los en in een iframe, op 390 en 1280 px).
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import {createRequire} from "node:module";
import {fileURLToPath} from "node:url";
const root=fileURLToPath(new URL("../",import.meta.url));
const html=fs.readFileSync(root+"index.html","utf8");
const config=fs.readFileSync(root+"peil-config.js","utf8");
const kopie=JSON.parse(fs.readFileSync(root+"peil/waarden.json","utf8"));
const script=html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]));
const init='  load();\n  setTab("t1");\n  renderAll();';
if(!script.includes(init))throw Error("test hook missing");
const expose=script.replace(init,init+'\n  window.test={state,renderAll,socialCompute,dossierTekst,dfPeilCtx,dfPeilWaarden,dfVerzoek,dfVerstuur,dfOpslaan,dfTitel,dfInhoud,DF_PEIL,DF_ALLEEN_TEKST};');
const RealDate=Date, RealTimeout=globalThis.setTimeout, RealFetch=globalThis.fetch;
const zetJaar=y=>{globalThis.Date=class extends RealDate{constructor(...a){a.length?super(...a):super(RealDate.UTC(y,5,1))}static now(){return RealDate.UTC(y,5,1)}}};
function boot(){
  const win={};new Function("window",config)(win);
  const elements=new Map();
  const make=()=>({value:"",innerHTML:"",textContent:"",hidden:false,disabled:false,style:{},classList:{add(){},remove(){}},addEventListener(){},setAttribute(){},appendChild(){}});
  const doc={getElementById:id=>{if(!ids.has(id))throw Error("DOM id missing "+id);if(!elements.has(id))elements.set(id,make());return elements.get(id)},querySelectorAll:()=>[],createElement:()=>make()};
  const store={};
  const ls={getItem:k=>Object.hasOwn(store,k)?store[k]:null,setItem(k,v){store[k]=v},removeItem(k){delete store[k]}};
  new Function("window","document","localStorage",expose)(win,doc,ls);
  return {t:win.test,el:id=>elements.get(id)};
}
let n=0;const ok=(v,m)=>{n++;if(!v)throw Error("FOUT: "+m)};
const has=(s,x,m)=>ok(String(s).includes(x),m+" (mist: "+x+")");
const hasNot=(s,x,m)=>ok(!String(s).includes(x),m+" (staat er toch in: "+x+")");
const gelijk=(a,b,m)=>ok(JSON.stringify(a)===JSON.stringify(b),m+"\n  gekregen: "+JSON.stringify(a)+"\n  verwacht: "+JSON.stringify(b));

// Het chambres d'hôtes-plan: 2 kamers, eigen jaaromzet 12.400, micro-BIC, Frans stelsel.
const cdhPlan=t=>{
  Object.assign(t.state.context,{residentie:"fr",sociaal:"fr",soort:"cdh",classificatie:"",activiteit:"cdh",start:"2025-04",adres:"Le Bourg, Sarlat",confirmedAddress:"Le Bourg, Sarlat",commune:"Sarlat-la-Canéda",insee:"24520"});
  Object.assign(t.state.project,{confirmed:"yes",eigenGebruik:0,unitCount:1,kamers:2});
  Object.assign(t.state.financials,{confirmed:"yes",opexEnergie:2000});
  Object.assign(t.state.marketing,{confirmed:"yes"});
  Object.assign(t.state.tax,{omzetBron:"manual",omzet:12400,kanaalKosten:0,regime:"micro",omzetVorig:12400,householdScope:"yes",socialMode:"patrimoine",startjaar:"na",btwBasis:"excl"});
  t.state.stappen.bevestigd[1]="2026-06-01";t.state.stappen.bevestigd[2]="2026-06-01";t.state.stappen.bevestigd[6]="2026-06-01";
};
const BASIS=["p.fr.micro.bic_verhuur","p.fr.ir.abattement_micro_verhuur"];
const MEUBLE=["p.fr.urssaf.drempel_meuble_tourisme","p.fr.lmp.drempel"];
const CDH=["p.fr.urssaf.drempel_chambres_hotes"];
const NIETRES=["p.fr.gite.minimumheffing_niet_residenten","p.fr.ir.schijven"];
const ZFRR=["p.fr.gite.zfrr_voorwaarden","p.fr.gite.degressieve_reeks"];
const TEKST=["p.fr.tva.franchise_drempels","p.fr.tva.parahotel_criteria","p.fr.tva.tarif_intermediaire","p.fr.cfe.minimum","p.fr.cfe.vrijstelling_oprichtingsjaar","p.fr.formaliteiten.guichet_unique","p.fr.gite.sejour_afdracht_platforms","p.fr.pv.terugname_afschrijvingen_vanaf","p.fr.gite.dpe_eisen_meuble_tourisme","p.fr.gite.registratienummer_wettelijk","p.fr.gite.classement_geldigheid","p.fr.gite.cdh_max_kamers_personen","p.fr.gite.hoofdverblijf_max_dagen","p.fr.gite.vrijstelling_kamer_passanten"];
const sorteer=a=>[...a].sort();
const idsVan=(ctx)=>{const p=boot0.t.dfPeilWaarden(ctx,kopie);return p?p.waarden.map(w=>w.id):[];};
const C0={act:"",res:"",sociaal:"",soc:"",zfrr:false};

let boot0;
try{
zetJaar(2026);
boot0=boot();

// 1. De tabel: elke parameter in de kopie is bewust wel (rekenwaarde of grens) of niet (alleen tekst) meegestuurd; geen onbekende ids, geen dubbelen.
{
  const tabel=boot0.t.DF_PEIL.map(r=>r.id);
  ok(new Set(tabel).size===tabel.length,"tabel: geen dubbele ids");
  const inKopie=kopie.parameters.map(p=>p.id);
  for(const id of tabel) ok(inKopie.includes(id),"tabel: "+id+" staat in peil/waarden.json");
  gelijk(sorteer(boot0.t.DF_ALLEEN_TEKST),sorteer(TEKST),"de lijst met alleen-tekst is vastgepind");
  for(const id of TEKST) ok(inKopie.includes(id)&&!tabel.includes(id),"alleen tekst, dus niet mee: "+id);
  for(const id of inKopie) ok(tabel.includes(id)||TEKST.includes(id),"nieuwe parameter in de kopie zonder beslissing (mee of alleen tekst): "+id);
  ok(tabel.length===12&&TEKST.length===14,"12 mee en 14 alleen tekst");
}

// 2. Per plansoort precies de juiste ids (exacte lijsten).
{
  const z=(o)=>sorteer(idsVan({...C0,...o}));
  gelijk(idsVan(C0),[],"zonder activiteit: niets");
  gelijk(z({act:"cdh",res:"fr",sociaal:"fr",soc:"patrimoine"}),sorteer([...BASIS,...CDH,"p.fr.ps.taux_lmnp"]),"chambres d'hôtes, Frans stelsel");
  gelijk(z({act:"meuble_non",res:"fr",sociaal:"fr",soc:"patrimoine"}),sorteer([...BASIS,...MEUBLE,"p.fr.ps.taux_lmnp"]),"gewone meublé (niet geclassificeerd)");
  gelijk(z({act:"meuble_classe",res:"fr",sociaal:"fr",soc:"patrimoine"}),sorteer([...BASIS,...MEUBLE,"p.fr.ps.taux_lmnp"]),"geclassificeerde meublé");
  gelijk(z({act:"cdh",res:"non",sociaal:"fr",soc:"patrimoine"}),sorteer([...BASIS,...CDH,...NIETRES,"p.fr.ps.taux_lmnp"]),"niet-resident");
  gelijk(z({act:"cdh",res:"fr",sociaal:"eea",soc:"patrimoine"}),sorteer([...BASIS,...CDH,"p.xb.deruyter.prelevement_solidarite"]),"EU-stelsel: 7,5 procent en niet 18,6");
  gelijk(z({act:"cdh",res:"fr",sociaal:"fr",soc:"patrimoine",zfrr:true}),sorteer([...BASIS,...CDH,...ZFRR,"p.fr.ps.taux_lmnp"]),"ZFRR bevestigd");
  gelijk(z({act:"cdh",res:"fr",sociaal:"fr",soc:"micro"}),sorteer([...BASIS,...CDH,"p.fr.sociaal.lasten_winst_verhuur"]),"micro-social");
  gelijk(z({act:"cdh",res:"fr",sociaal:"fr",soc:""}),sorteer([...BASIS,...CDH]),"geen sociaal bedrag: geen sociale parameter");
  gelijk(z({act:"own_home"}),sorteer(BASIS),"eigen woning: alleen micro en abattement");
  // Nooit de tekst-ids, voor welk plan ook.
  for(const act of ["cdh","meuble_non","meuble_classe","own_home"]) for(const res of ["fr","non"]) for(const zfrr of [false,true]) for(const [soc,sociaal] of [["patrimoine","fr"],["patrimoine","eea"],["micro","fr"],["",""]]){
    const g=idsVan({...C0,act,res,zfrr,soc,sociaal});
    ok(!g.some(i=>TEKST.includes(i)),"geen alleen-tekst-id in "+[act,res,zfrr,soc,sociaal].join("/"));
    ok(act==="cdh"||!g.includes("p.fr.urssaf.drempel_chambres_hotes"),"drempel cdh alleen bij chambres d'hôtes");
    ok(!["cdh","own_home"].includes(act)||(!g.includes("p.fr.urssaf.drempel_meuble_tourisme")&&!g.includes("p.fr.lmp.drempel")),"geen meublé-grenzen bij "+act);
  }
}

// 3. Waarde en datum: getal als getal, samengestelde waarde als de weergave van Peil (tekst), datum is de verificatiedatum.
{
  const p=boot0.t.dfPeilWaarden({...C0,act:"meuble_classe",res:"non",zfrr:true,soc:"patrimoine",sociaal:"fr"},kopie);
  ok(p.waarden.length===9,"meublé, niet-resident, ZFRR: 9 waarden ("+p.waarden.length+")");
  ok(p.stand===kopie.stand,"stand uit de kopie");
  for(const w of p.waarden){
    const k=kopie.parameters.find(x=>x.id===w.id);
    ok(w.datum===k.verificatiedatum&&/^\d{4}-\d{2}-\d{2}$/.test(w.datum),w.id+": datum is de verificatiedatum");
    if(typeof k.waarde==="number") ok(w.waarde===k.waarde&&typeof w.waarde==="number",w.id+": getal als getal");
    else ok(w.waarde===k.waarde_weergave&&typeof w.waarde==="string"&&w.waarde.length<=1000,w.id+": samengesteld als waarde_weergave");
  }
  const lmp=p.waarden.find(w=>w.id==="p.fr.lmp.drempel"), mic=p.waarden.find(w=>w.id==="p.fr.micro.bic_verhuur");
  ok(lmp.waarde===23000,"enkelvoudige waarde als getal");
  ok(typeof mic.waarde==="string"&&mic.waarde.includes("15.000"),"micro-BIC: de weergave van Peil");
  // Zonder bruikbare kopie geen waarden.
  for(const k of [null,undefined,{},{parameters:"x"},{parameters:[]}]) ok(boot0.t.dfPeilWaarden({...C0,act:"cdh"},k)===null,"onbruikbare kopie geeft geen Peil-waarden: "+JSON.stringify(k));
  // Een parameter met status (geen vastgestelde waarde) gaat niet mee.
  const k2={stand:"2026-12-06",parameters:kopie.parameters.map(x=>x.id==="p.fr.lmp.drempel"?{...x,status:"te_verifieren"}:x)};
  ok(!boot0.t.dfPeilWaarden({...C0,act:"meuble_non"},k2).waarden.some(w=>w.id==="p.fr.lmp.drempel"),"parameter met status gaat niet mee");
}

// 4. Het verzoek voor het chambres d'hôtes-plan.
{
  const {t}=boot();cdhPlan(t);t.renderAll();
  const nu=new RealDate("2026-12-18T10:00:00Z");
  const v=t.dfVerzoek(kopie,nu);
  gelijk(Object.keys(v).sort(),["inhoud","metadata","promptPath","sourceGeneratedAt","titel"],"velden van het verzoek");
  ok(v.titel==="GîteKompas: plan chambres d’hôtes","titel met soort activiteit: "+v.titel);
  ok(v.promptPath==="ondernemen.gitekompas","promptPath");
  ok(v.sourceGeneratedAt==="2026-12-18T10:00:00.000Z","sourceGeneratedAt is een ISO-datum");
  gelijk(Object.keys(v.metadata).sort(),["bron","peil","terug_url"],"metadata: alleen bron, terug_url en peil");
  ok(v.metadata.bron==="GîteKompas"&&v.metadata.terug_url==="https://infofrankrijk.com/gitekompas/","bron en terug_url");
  ok(new URL(v.metadata.terug_url).protocol==="https:","terug_url is https");
  ok(new TextEncoder().encode(JSON.stringify(v.metadata)).length<20000,"metadata onder 20 kB");
  gelijk(sorteer(v.metadata.peil.waarden.map(w=>w.id)),sorteer([...BASIS,...CDH,"p.fr.ps.taux_lmnp"]),"chambres d'hôtes, Frans stelsel, patrimoine: de juiste Peil-waarden");
  ok(v.metadata.peil.waarden.length<=100,"hooguit 100 Peil-waarden");
  ok(t.socialCompute().kind==="patrimoine","scenario: sociale heffing patrimoine");
  // Inhoud: dossierTekst, alleen de eerste regel is de titel; het korte antwoord staat vooraan en de eerste 600 tekens zijn bruikbaar.
  const dt=t.dossierTekst();
  ok(v.inhoud===dt.replace(/^# [^\n]*\n/,"# GîteKompas: plan chambres d’hôtes\n"),"inhoud is dossierTekst met alleen de eerste regel vervangen");
  ok(v.inhoud.slice(v.inhoud.indexOf("\n"))===dt.slice(dt.indexOf("\n")),"de rest van de inhoud is ongewijzigd");
  const eerste=v.inhoud.slice(0,600);
  has(eerste,"chambres d’hôtes","eerste 600 tekens: soort activiteit");
  has(eerste,"## Kort antwoord","eerste 600 tekens: Kort antwoord");
  has(eerste,"**Regime 2026:** Micro-BIC","eerste 600 tekens: regime");
  has(eerste,"**Belastbaar bedrag:** € 6.200","eerste 600 tekens: belastbaar bedrag");
  has(eerste,"Nog open:","eerste 600 tekens: wat nog open staat");
  ok(!/^# GîteKompas – Van eerste idee/.test(v.inhoud),"geen algemene toolnaam als titel");
  // Geen planinhoud in een webadres: de enige adressen in het verzoek zijn de vaste adressen en bronlinks in de tekst.
  hasNot(JSON.stringify(v.metadata),"12400","metadata bevat geen invoer van het plan");
  hasNot(JSON.stringify(v.metadata),"Sarlat","metadata bevat geen adres van het plan");
}

// 5. Verzenden: adres met www, POST met JSON, link met id; elke fout is een uitzondering.
{
  const calls=[];
  const goed=async(u,o)=>{calls.push({u,o});return {ok:true,status:200,json:async()=>({id:"3f2c-ab/12 x"})};};
  const adres=await boot0.t.dfVerstuur({titel:"x"},goed);
  ok(calls.length===1&&calls[0].u==="https://www.dossierfrankrijk.nl/api/pending","POST naar het adres met www");
  ok(calls[0].o.method==="POST"&&calls[0].o.headers["Content-Type"]==="application/json"&&calls[0].o.body==='{"titel":"x"}',"POST met JSON");
  ok(adres==="https://www.dossierfrankrijk.nl/importeer?id=3f2c-ab%2F12%20x","link met geëncodeerde id");
  const faalt=async(f,m)=>{ let fout=null; try{ await boot0.t.dfVerstuur({},f); }catch(e){ fout=e; } ok(fout,m); };
  await faalt(async()=>({ok:false,status:500,json:async()=>({})}),"HTTP 500 is een fout");
  await faalt(async()=>({ok:false,status:500,json:async()=>({id:"toch-een-id"})}),"HTTP 500 is een fout, ook met een id in het antwoord");
  await faalt(async()=>({ok:false,status:400,json:async()=>({error:"x"})}),"HTTP 400 is een fout");
  await faalt(async()=>({ok:true,status:200,json:async()=>({})}),"antwoord zonder id is een fout");
  await faalt(async()=>({ok:true,status:200,json:async()=>null}),"antwoord zonder inhoud is een fout");
  await faalt(async()=>{throw new TypeError("Failed to fetch");},"geen netwerk is een fout");
  // Time-out na 15 seconden (hier versneld).
  let ms=null;
  globalThis.setTimeout=(f,d,...a)=>{ if(d===15000){ ms=d; return RealTimeout(f,10); } return RealTimeout(f,d,...a); };
  try{ await faalt(()=>new Promise(()=>{}),"een verzoek dat niet antwoordt loopt af"); }finally{ globalThis.setTimeout=RealTimeout; }
  ok(ms===15000,"time-out van 15 seconden");
}

// 6. De knop: dubbelklik geeft één verzoek, melding bij succes en bij fouten, knop weer bruikbaar.
{
  const {t,el}=boot();cdhPlan(t);t.renderAll();
  const posts=[], haalOk=async(u,o)=>{
    if(u==="peil/waarden.json") return {ok:true,json:async()=>kopie};
    posts.push(JSON.parse(o.body)); await new Promise(r=>RealTimeout(r,20)); return {ok:true,status:200,json:async()=>({id:"abc-123"})};
  };
  const [a,b]=await Promise.all([t.dfOpslaan(haalOk),t.dfOpslaan(haalOk)]);
  ok(posts.length===1,"dubbelklik: één verzoek ("+posts.length+")");
  ok(a==="https://www.dossierfrankrijk.nl/importeer?id=abc-123"&&b===null,"het tweede verzoek wacht niet op en maakt niets");
  ok(posts[0].metadata.peil.waarden.length===4,"Peil-waarden uit de kopie meegestuurd");
  const m=el("dfMelding").innerHTML;
  has(m,'href="https://www.dossierfrankrijk.nl/importeer?id=abc-123"',"link naar Mijn dossier");has(m,"Open mijn dossier","linktekst");has(m,'rel="noopener"',"rel=noopener");has(m,'target="_blank"',"nieuw tabblad");
  has(m,"Je plan staat klaar","succesmelding in de je-vorm");has(m,"dan zie je daar een rode stip","rode stip bij wijziging");hasNot(m,"Peil","geen jargon");hasNot(m,"melding","geen belofte van een bericht");
  ok(el("btnDF").disabled===false&&el("btnDF").textContent==="Opslaan in Mijn dossier","knop weer bruikbaar na succes");
  // Opnieuw klikken mag (plan gewijzigd): een tweede verzoek.
  await t.dfOpslaan(haalOk);ok(posts.length===2,"na afloop kan opnieuw worden opgeslagen");
  // Kopie niet bereikbaar: opslaan zonder Peil-waarden, en dat staat erbij.
  const zonder=[];
  await t.dfOpslaan(async(u,o)=>{ if(u==="peil/waarden.json") throw new TypeError("netwerk"); zonder.push(JSON.parse(o.body)); return {ok:true,json:async()=>({id:"z1"})}; });
  ok(zonder.length===1&&zonder[0].metadata.peil===undefined&&zonder[0].metadata.bron==="GîteKompas","zonder kopie: opgeslagen zonder Peil-waarden");
  has(el("dfMelding").innerHTML,"geen rode stip bij een wijziging","melding legt uit dat de signalering ontbreekt");
  // Kopie onbruikbaar (geen JSON, 404): ook zonder Peil-waarden.
  const z2=[];
  await t.dfOpslaan(async(u,o)=>{ if(u==="peil/waarden.json") return {ok:false,status:404}; z2.push(JSON.parse(o.body)); return {ok:true,json:async()=>({id:"z2"})}; });
  ok(z2.length===1&&z2[0].metadata.peil===undefined,"kopie 404: zonder Peil-waarden");
  // Fouten: gewone melding, niets kwijt, verwijzing naar Print/PDF en Kopieer als tekst, geen technische tekst.
  for(const [naam,haal] of [["HTTP 500",async(u)=>u==="peil/waarden.json"?{ok:true,json:async()=>kopie}:{ok:false,status:500,json:async()=>({})}],["geen netwerk",async(u)=>{ if(u==="peil/waarden.json") return {ok:true,json:async()=>kopie}; throw new TypeError("Failed to fetch"); }],["geen id",async(u)=>u==="peil/waarden.json"?{ok:true,json:async()=>kopie}:{ok:true,json:async()=>({})}]]){
    const r=await t.dfOpslaan(haal);const f=el("dfMelding").innerHTML;
    ok(r===null,naam+": geen adres");
    has(f,"lukt nu niet",naam+": melding");has(f,"Er is niets kwijt",naam+": niets kwijt");has(f,"Print / PDF",naam+": verwijst naar Print / PDF");has(f,"Kopieer als tekst",naam+": verwijst naar Kopieer als tekst");
    hasNot(f,"HTTP",naam+": geen technische tekst");hasNot(f,"Failed",naam+": geen Engelse foutmelding");ok(!/\b(u|uw)\b/i.test(f.replace(/<[^>]*>/g,"")),naam+": geen u-vorm");hasNot(f,"Open mijn dossier",naam+": geen link bij een fout");
    ok(el("btnDF").disabled===false&&el("btnDF").textContent==="Opslaan in Mijn dossier",naam+": knop weer bruikbaar");
  }
}

// 7. Niet-resident en ZFRR in een echt plan: de extra parameters gaan mee.
{
  const {t}=boot();cdhPlan(t);t.state.context.residentie="non";t.state.context.sociaal="eea";t.state.tax.worldIncome=30000;t.renderAll();
  const w=t.dfVerzoek(kopie,new RealDate()).metadata.peil.waarden.map(x=>x.id);
  ok(w.includes("p.fr.gite.minimumheffing_niet_residenten")&&w.includes("p.fr.ir.schijven"),"niet-residentplan: minimumheffing en schijven");
  ok(!w.includes("p.fr.gite.zfrr_voorwaarden"),"zonder ZFRR niet");
  const {t:u}=boot();cdhPlan(u);u.renderAll();
  const w2=u.dfVerzoek(kopie,new RealDate()).metadata.peil.waarden.map(x=>x.id);
  ok(!w2.includes("p.fr.gite.minimumheffing_niet_residenten")&&!w2.includes("p.fr.ir.schijven"),"residentplan: geen minimumheffing");
}

// 8. Er gaat niets het apparaat uit voor de klik: boot, alle stappen renderen en het dossier opmaken doen geen enkel netwerkverzoek.
{
  const aanroepen=[];globalThis.fetch=(...a)=>{aanroepen.push(String(a[0]));return Promise.reject(new Error("geen netwerk in de test"));};
  try{
    const {t}=boot();cdhPlan(t);t.renderAll();t.dossierTekst();t.dfVerzoek(kopie,new RealDate());t.dfPeilCtx();t.renderAll();
    ok(aanroepen.length===0,"geen netwerkverzoek zonder klik: "+aanroepen.join(", "));
  }finally{ globalThis.fetch=RealFetch; }
  const init=script.slice(script.indexOf("// --- Init ---"));
  hasNot(init,"dfOpslaan(","de init start het opslaan niet");
  ok((script.match(/dossierfrankrijk\.nl/g)||[]).length===1,"het adres staat op één plek (de constante): "+(script.match(/dossierfrankrijk\.nl/g)||[]).length);
  ok((script.match(/fetch\(/g)||[]).length===3,"fetch(: geocoder, mairie en de knop (3): "+(script.match(/fetch\(/g)||[]).length);
  ok(/\$\("btnDF"\)\.addEventListener\("click",\(\)=>\{ dfOpslaan\(/.test(script),"het opslaan hangt alleen aan de klik op de knop");
}

// 9. Teksten: wat waar is, en geen oude beweringen.
{
  const zin="Je invoer blijft in je browser, tot je zelf kiest voor Opslaan in Mijn dossier.";
  ok((html.split(zin).length-1)>=2,"de zin staat bij de knop en in het kaartje Tussentijds opslaan");
  has(html,'id="dfUitleg">Bewaren is voor abonnees van Infofrankrijk.</p>',"één regel bij de knop: bewaren is voor abonnees");
  has(html,"Het gaat pas het apparaat uit als jij zelf kiest voor Opslaan in Mijn dossier","zijbalk");
  has(html,"tot je zelf kiest voor Opslaan in Mijn dossier;","privacytekst");
  has(html,"het gaat pas het apparaat uit als jij zelf kiest voor Opslaan in Mijn dossier","dossier: Over dit dossier");
  for(const oud of ["er is geen automatische koppeling","er is niets verstuurd","niet op een server, niet in de cache en niet gedeeld met anderen. Je kunt dus altijd terugkomen.</p>"]) hasNot(html,oud,"oude bewering weg");
  // Knop en melding: bestaande stijl, niet in print, role=status; geen lange streepjes in wat dit onderdeel toevoegt.
  has(html,"Je plan gaat naar Mijn dossier, samen met de bedragen en grenzen waarmee het is gerekend. Verandert daar later iets aan, dan zie je een rode stip in Mijn dossier.","kaart: tekst zonder jargon en zonder belofte van een bericht");
  has(html,".btn-primary:hover{background:#5E0000;border-color:#5E0000;color:#fff;filter:none}","hover van de hoofdknop: effen donkerder rood met witte tekst");
  const blok=html.match(/<div class="card no-print" id="dfBlok"[\s\S]*?<\/div>\s*<\/div>/)[0];
  hasNot(blok,"Peil","kaart zonder het woord Peil");has(blok,'class="btn btn-primary" id="btnDF"',"knop in de bestaande stijl");has(blok,'role="status"',"role=status");has(blok,"no-print","niet in print");
  const js=script.slice(script.indexOf("// --- Opslaan in Mijn dossier"),script.indexOf("function renderSide"));
  ok(!/[—–]/.test(blok+js),"geen lange streepjes in blok en code");
  ok(!/window\.open\(/.test(html),"geen window.open (een popup kan geblokkeerd zijn): een blijvende link");
}
console.log("GîteKompas V24 deel 1: "+n+" controles geslaagd.");
}finally{ globalThis.Date=RealDate; globalThis.setTimeout=RealTimeout; globalThis.fetch=RealFetch; }

// Deel 2. Browser (390 en 1280 px, los en in een iframe) met een nagebootst verzoek: er gaat nooit iets naar het echte dossierfrankrijk.nl.
const require=createRequire(import.meta.url);
const {chromium}=require("playwright");
zetJaar(2026);
const {t:ts}=boot();cdhPlan(ts);ts.renderAll();
const bewaard=JSON.stringify({schema:4,...ts.state});
globalThis.Date=RealDate;
const types={".html":"text/html; charset=utf-8",".js":"text/javascript",".woff2":"font/woff2",".json":"application/json"};
const server=http.createServer((q,r)=>{
  const rel=decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/,"")||"index.html";
  const f=path.join(root,rel);
  if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end();}
  r.writeHead(200,{"content-type":types[path.extname(f)]||"application/octet-stream"});r.end(fs.readFileSync(f));
});
await new Promise(res=>server.listen(0,"127.0.0.1",res));
const base="http://127.0.0.1:"+server.address().port, toolUrl=base+"/index.html#stap-7";
const dir=fs.mkdtempSync(path.join(os.tmpdir(),"gk-v24-"));
const gast=w=>{const f=path.join(dir,"gast-"+w+".html");fs.writeFileSync(f,`<!doctype html><meta charset="utf-8"><body style="margin:0"><iframe id="gk" src="${toolUrl}" title="GîteKompas" style="border:0;width:${w}px;height:700px"></iframe><script>var fr=document.getElementById("gk");window.addEventListener("message",function(e){var d=e.data;if(d&&d.bron==="gitekompas"&&d.type==="hoogte"&&d.hoogte>0)fr.style.height=d.hoogte+"px";});</script></body>`);return "file://"+f;};
const CORS={"access-control-allow-origin":"*","access-control-allow-headers":"content-type","access-control-allow-methods":"POST, OPTIONS"};
const browser=await chromium.launch();
const stuur=[];                     // alle echte verzoeken buiten de lokale server
try{
  for(const modus of ["los","iframe"]) for(const w of [390,1280]){
    const tag=" ("+modus+", "+w+")";
    const ctx=await browser.newContext({viewport:{width:w,height:900},locale:"nl-NL",isMobile:w<500,hasTouch:w<500});
    await ctx.addInitScript(s=>{ try{ if(!localStorage.getItem("gitekompas_v1")) localStorage.setItem("gitekompas_v1",s); }catch(e){} },bewaard);
    const posten=[], buiten=[];
    let gedrag="ok";               // ok | 500 | netwerk
    let peilGedrag="ok";           // ok | weg
    await ctx.route(/.*/,async r=>{
      const rq=r.request(), u=rq.url();
      if(u.startsWith(base)||u.startsWith("file:")){
        if(peilGedrag==="weg"&&u.includes("/peil/waarden.json")) return r.abort();
        return r.continue();
      }
      buiten.push(rq.method()+" "+u);
      if(u==="https://www.dossierfrankrijk.nl/api/pending"){
        if(rq.method()==="OPTIONS") return r.fulfill({status:204,headers:CORS});
        posten.push(rq.postDataJSON());
        if(gedrag==="netwerk") return r.abort();
        await new Promise(x=>RealTimeout(x,150));
        if(gedrag==="500") return r.fulfill({status:500,headers:{...CORS,"content-type":"application/json"},body:'{"error":"x"}'});
        return r.fulfill({status:200,headers:{...CORS,"content-type":"application/json"},body:JSON.stringify({id:"test-id-"+posten.length})});
      }
      return r.abort();
    });
    const page=await ctx.newPage();page.setDefaultTimeout(8000);
    const errs=[];page.on("pageerror",e=>errs.push(String(e)));
    let F, hoofd;
    if(modus==="los"){ await page.goto(toolUrl); F=page; hoofd=page; }
    else { await page.goto(gast(w)); F=page.frameLocator("#gk"); hoofd=page.frame({url:/index\.html/}); }
    await F.locator("#stap-7").waitFor({state:"visible"});
    const knop=F.locator("#btnDF"), vak=F.locator("#dfMelding");
    ok(await knop.isVisible(),"knop zichtbaar"+tag);
    ok(buiten.length===0,"nog niets het apparaat uit voor de klik"+tag+": "+buiten.join(", "));
    const kb=await knop.boundingBox();ok(kb.height>=44,"knop minstens 44 px hoog ("+kb.height+")"+tag);
    ok(kb.width<=w+1&&kb.x>=0,"knop past in de breedte"+tag);
    ok(await vak.getAttribute("role")==="status","melding heeft role=status"+tag);
    ok((await F.locator("#dfUitleg").innerText()).trim()==="Bewaren is voor abonnees van Infofrankrijk.","regel bij de knop"+tag);
    const geenScroll=()=>hoofd.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1);
    ok(await geenScroll(),"geen horizontale scroll voor de klik"+tag);

    // Succes, met dubbelklik: één verzoek.
    await knop.dblclick();
    await F.locator("#dfMelding a").waitFor({state:"visible"});
    ok(posten.length===1,"dubbelklik geeft één verzoek ("+posten.length+")"+tag);
    const p=posten[0];
    gelijk(Object.keys(p).sort(),["inhoud","metadata","promptPath","sourceGeneratedAt","titel"],"velden van het verzoek"+tag);
    ok(p.titel==="GîteKompas: plan chambres d’hôtes"&&p.promptPath==="ondernemen.gitekompas","titel en promptPath"+tag);
    ok(p.inhoud.startsWith("# GîteKompas: plan chambres d’hôtes\n\n## Kort antwoord")&&p.inhoud.slice(0,600).includes("Micro-BIC"),"inhoud begint met het korte antwoord"+tag);
    ok(p.inhoud.includes("12.400")||p.inhoud.includes("Kasstroom"),"het plan zit in het verzoek"+tag);
    gelijk(sorteer(p.metadata.peil.waarden.map(x=>x.id)),sorteer([...BASIS,...CDH,"p.fr.ps.taux_lmnp"]),"Peil-waarden van dit plan (kopie via dezelfde origin)"+tag);
    ok(p.metadata.peil.stand===kopie.stand&&p.metadata.bron==="GîteKompas"&&p.metadata.terug_url==="https://infofrankrijk.com/gitekompas/","stand, bron en terug_url"+tag);
    ok(buiten.every(x=>/^(POST|OPTIONS) https:\/\/www\.dossierfrankrijk\.nl\/api\/pending$/.test(x)),"alleen het nagebootste verzoek naar het adres met www"+tag+": "+buiten.join(", "));
    ok(!buiten.some(x=>x.includes("12400")||x.includes("Sarlat")||x.includes("Kort")),"planinhoud niet in een webadres"+tag);
    const link=F.locator("#dfMelding a");
    ok((await link.getAttribute("href"))==="https://www.dossierfrankrijk.nl/importeer?id=test-id-1"&&(await link.getAttribute("target"))==="_blank"&&/noopener/.test(await link.getAttribute("rel")),"blijvende link naar Mijn dossier"+tag);
    const lb=await link.boundingBox();ok(lb.height>=44,"link minstens 44 px hoog ("+lb.height+")"+tag);ok(lb.x>=0&&lb.x+lb.width<=w+1,"link past in de breedte"+tag);
    await hoofd.waitForTimeout(400);
    ok(await link.isVisible(),"de link blijft staan"+tag);
    ok(await geenScroll(),"geen horizontale scroll na opslaan"+tag);
    ok(await knop.isEnabled()&&(await knop.innerText())==="Opslaan in Mijn dossier","knop weer bruikbaar"+tag);
    ok(await hoofd.evaluate(()=>document.activeElement&&document.activeElement.id)==="dfOpen","focus staat na succes op Open mijn dossier"+tag);
    // Hover: leesbaar (de muis staat na de klik nog op de knop).
    await knop.hover();await hoofd.waitForTimeout(400);
    const hv=await knop.evaluate(e=>{const c=getComputedStyle(e);return c.backgroundColor+"|"+c.color;});
    ok(hv==="rgb(94, 0, 0)|rgb(255, 255, 255)","hover: effen #5E0000 met witte tekst ("+hv+")"+tag);
    ok(/dan zie je daar een rode stip/.test(await vak.innerText())&&!/Peil/.test(await vak.innerText()),"melding over de rode stip"+tag);

    // Print: het blok staat er niet.
    await page.emulateMedia({media:"print"});
    ok(!(await F.locator("#dfBlok").isVisible()),"niet in print"+tag);
    await page.emulateMedia({media:"screen"});

    // Zonder Peil-kopie: opslaan zonder Peil-waarden.
    peilGedrag="weg";
    await knop.click();await F.locator("#dfMelding a").waitFor({state:"visible"});
    await hoofd.waitForFunction(()=>/geen rode stip bij een wijziging/.test(document.getElementById("dfMelding").innerText));
    ok(posten.length===2&&posten[1].metadata.peil===undefined,"zonder kopie: zonder Peil-waarden"+tag);
    peilGedrag="ok";

    // Fouten: HTTP 500 en geen netwerk.
    for(const g of ["500","netwerk"]){
      gedrag=g;const voor=posten.length;
      await knop.click();
      await F.locator("#dfMelding .alert.danger").waitFor({state:"visible"});
      const tekst=await vak.innerText();
      ok(posten.length===voor+1,g+": één verzoek"+tag);
      ok(/lukt nu niet/.test(tekst)&&/niets kwijt/.test(tekst)&&/Print \/ PDF/.test(tekst)&&/Kopieer als tekst/.test(tekst),g+": gewone melding met verwijzing"+tag);
      ok(!/HTTP|Failed|error/i.test(tekst),g+": geen technische tekst"+tag);
      ok(await F.locator("#dfMelding a").count()===0,g+": geen link bij een fout"+tag);
      ok(await F.locator("#btnPrint").isVisible()&&await F.locator("#btnKopieer").isVisible(),g+": Print / PDF en Kopieer als tekst blijven bestaan"+tag);
      ok(await knop.isEnabled(),g+": knop weer bruikbaar"+tag);
      ok(await hoofd.evaluate(()=>document.activeElement&&document.activeElement.id)==="btnDF",g+": focus terug op de knop"+tag);
      ok((await vak.getAttribute("role"))==="status"&&/lukt nu niet/.test(await vak.innerText()),g+": melding via role=status"+tag);
      const hf=await knop.evaluate(e=>getComputedStyle(e).color);ok(hf==="rgb(255, 255, 255)",g+": knoptekst leesbaar na een fout ("+hf+")"+tag);
      ok(await geenScroll(),g+": geen horizontale scroll"+tag);
      const fb=await vak.boundingBox();ok(fb.x>=0&&fb.x+fb.width<=w+1,g+": melding past in de breedte"+tag);
    }
    // Na een fout lukt opnieuw opslaan.
    gedrag="ok";await knop.click();await F.locator("#dfMelding a").waitFor({state:"visible"});
    ok(await F.locator("#dfMelding .alert.ok").count()===1,"opnieuw opslaan lukt na een fout"+tag);
    ok(errs.length===0,"geen scriptfouten"+tag+": "+errs.join("; "));
    await ctx.close();
  }
}finally{ await browser.close(); server.close(); }
console.log("GîteKompas V24: "+n+" controles geslaagd.");
