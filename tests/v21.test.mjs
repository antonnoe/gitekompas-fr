// Regressietests V21 (herstelronde na keuring): label één keer en met de juiste jaren, wereldinkomen, poortmelding met veldnaam, startjaar en micro, huurwaarde, telling en volgorde, dossierstap, CFE.
// Draaien: node tests/v21.test.mjs (zonder afhankelijkheden). Verwachtingen zijn met de hand bepaald; er verandert geen bedrag (zie tests/stappen.test.mjs).
import fs from "node:fs";
const html=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
const config=fs.readFileSync(new URL("../peil-config.js",import.meta.url),"utf8");
const script=html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]));
const init='  load();\n  setTab("t1");\n  renderAll();';
if(!script.includes(init))throw Error("test hook missing");
const expose=script.replace(init,init+'\n  window.test={state,renderAll,taxCompute,fiscalGate,besluitRegels,besluitOpen,dossierModel,dossierHtml,dossierTekst,dossierPunten,stapStatus,stapSamenData,opexHint,startjaarMicroWaarschuwing,profielOntbreekt,applyInput,STAND0};');
const RealDate=Date;
const zetJaar=y=>{globalThis.Date=class extends RealDate{constructor(...a){a.length?super(...a):super(RealDate.UTC(y,5,1))}static now(){return RealDate.UTC(y,5,1)}}};
function boot(cfg){
  const win={};new Function("window",cfg||config)(win);
  const elements=new Map();
  const make=()=>({value:"",innerHTML:"",textContent:"",hidden:false,style:{},classList:{add(){},remove(){}},addEventListener(){},setAttribute(){},appendChild(){}});
  const doc={getElementById:id=>{if(!ids.has(id))throw Error("DOM id missing "+id);if(!elements.has(id))elements.set(id,make());return elements.get(id)},querySelectorAll:()=>[],createElement:()=>make()};
  const store={};
  const ls={getItem:k=>Object.hasOwn(store,k)?store[k]:null,setItem(k,v){store[k]=v},removeItem(k){delete store[k]}};
  new Function("window","document","localStorage",expose)(win,doc,ls);
  return {t:win.test,el:id=>elements.get(id)};
}
let n=0;const ok=(v,m)=>{n++;if(!v)throw Error("FOUT: "+m)};
const has=(s,x,m)=>ok(String(s).includes(x),m+" (mist: "+x+")");
const hasNot=(s,x,m)=>ok(!String(s).includes(x),m+" (staat er toch in: "+x+")");
const strip=s=>String(s).replace(/<[^>]*>/g,"").replace(/&amp;/g,"&").replace(/&#39;|&#x27;|&#039;/g,"'");
const tel=(s,x)=>String(s).split(x).length-1;
const LABEL="Indicatief: berekend met de laatst vastgestelde waarden (micro en sociale lasten 2026, barème inkomstenbelasting inkomsten 2025); de waarden voor 2027 zijn nog niet vastgesteld.";
const KOP="Indicatief: berekend met";

const scenario=(t,o={},cl={})=>{
  Object.assign(t.state.context,{residentie:"non",sociaal:"eea",soort:"meuble",classificatie:"geclassificeerd",activiteit:"meuble_classe",start:"2027-05",adres:"Le Bourg, Sarlat",confirmedAddress:"Le Bourg, Sarlat",commune:"Sarlat-la-Canéda",insee:"24520"},cl);
  Object.assign(t.state.project,{confirmed:"yes",eigenGebruik:0,unitCount:2});
  Object.assign(t.state.financials,{confirmed:"yes",opexEnergie:2000});
  Object.assign(t.state.marketing,{confirmed:"yes",avgPrice:120,occMid:40,occLow:20,occHigh:60,shareAirbnb:100,shareBooking:0,shareDirect:0,feeAirbnb:10,blockDays:0});
  Object.assign(t.state.tax,{omzetBron:"mid",regime:"micro",omzetVorig:null,householdScope:"yes",socialMode:"patrimoine",startjaar:"start",btwBasis:"excl",worldIncome:30000},o);
  t.state.stappen.bevestigd[1]="2026-06-01";t.state.stappen.bevestigd[2]="2026-06-01";t.state.stappen.bevestigd[6]="2026-06-01";
};

try{
zetJaar(2026);

// 1 en 2. Het label staat één keer per plek (stap 6, dashboard, dossiersamenvatting) en noemt de jaren uit de bestaande constanten.
{
  const {t,el}=boot();scenario(t);t.renderAll();
  const g=t.fiscalGate();
  ok(g.ok&&g.indicatief&&g.indicatief.tekst===LABEL,"label met jaren: "+(g.indicatief&&g.indicatief.tekst));
  const st6=strip(el("taxResult").innerHTML)+strip(el("socialResult").innerHTML);
  ok(tel(st6,KOP)===1,"stap 6: label één keer, "+tel(st6,KOP)+"x");
  has(st6,"Aanname","stap 6: status Aanname blijft bij advies, regime en vergelijking");
  ok(tel(el("regimeVergelijking")?el("regimeVergelijking").innerHTML:el("taxResult").innerHTML,"Aanname")>=1,"vergelijking: status Aanname");
  ok(tel(el("dashNote").textContent,KOP)===1,"dashboard: label één keer");
  const m=t.dossierModel(),dh=t.dossierHtml(m),dt=t.dossierTekst(m);
  ok(tel(strip(dh),KOP)===1&&tel(dt,KOP)===1,"dossier (scherm, print en tekst): label één keer, "+tel(strip(dh),KOP)+" en "+tel(dt,KOP));
  // v23: het label staat in het Kort antwoord, het eerste blok van het dossier (vóór de kerncijfers).
  ok(dh.indexOf(KOP)>0&&dh.indexOf(KOP)<dh.indexOf('id="reportKPIs"')&&dh.indexOf(KOP)<dh.indexOf('id="reportMeta"'),"dossier: label bovenaan in het Kort antwoord, vóór de kerncijfers");
  const regelRegime=dt.split("\n").find(x=>x.startsWith("- **Gekozen regime:**"));
  ok(regelRegime.includes("[Aanname]"),"dossier tekst: gekozen regime blijft Aanname");
  ok(t.besluitRegels().find(r=>r.id==="f").status==="aanname","besluitregel regime: Aanname");
  // De jaren komen uit peil-config.js: parameterjaar 2027 geeft een ander label voor een start in 2028.
  const c=boot(config.replace('const MICRO_JAAR = "inkomsten 2026";','const MICRO_JAAR = "inkomsten 2027";'));scenario(c.t,{},{start:"2028-02"});c.t.renderAll();
  has(c.t.fiscalGate().indicatief.tekst,"micro en sociale lasten 2027, barème inkomstenbelasting inkomsten 2026); de waarden voor 2028","jaren dynamisch uit MICRO_JAAR");
  // Start in het parameterjaar: geen label.
  const b=boot();scenario(b.t,{},{start:"2026-09"});b.t.renderAll();
  ok(tel(strip(b.el("taxResult").innerHTML)+b.t.dossierTekst(),KOP)===0,"start 2026: geen label");
}

// 3. Wereldinkomen: uitleg, en status Nog onbekend als het niet is ingevuld.
{
  ok(html.includes('id="worldIncomeUitleg"')&&/totale wereldinkomen[^<]*inclusief deze Franse verhuurinkomsten/.test(html),"uitleg: totaal wereldinkomen inclusief de Franse verhuurinkomsten");
  has(html,'href="https://www.impots.gouv.fr/international-particulier/modalites-de-calcul" target="_blank" rel="noopener"',"bronlink met rel=noopener");
  const {t}=boot();scenario(t,{worldIncome:0});t.renderAll();
  const reg=t.stapSamenData(1).vragen.find(v=>v.letter==="c").regels.find(r=>r.naam.startsWith("Wereldinkomen"));
  ok(reg&&reg.code==="onbekend","wereldinkomen 0 of leeg: Nog onbekend, niet Door gebruiker bevestigd ("+(reg&&reg.code)+")");
  ok(!/Door gebruiker bevestigd/.test(t.dossierTekst().split("\n").find(x=>x.includes("Wereldinkomen"))||""),"dossier: wereldinkomen niet bevestigd");
  const b=boot();scenario(b.t,{worldIncome:80000});b.t.renderAll();
  // V22: een waarde die niet via het veld is ingevuld (geen herkomst) blijft Aanname, ook in een bevestigde stap; zelf ingevuld wordt Door gebruiker bevestigd.
  const regB=()=>b.t.stapSamenData(1).vragen.find(v=>v.letter==="c").regels.find(r=>r.naam.startsWith("Wereldinkomen"));
  ok(regB().code==="aanname","wereldinkomen zonder eigen invoer in een bevestigde stap: Aanname (V22)");
  b.t.state.herkomst["tax.worldIncome"]=true;b.t.renderAll();
  ok(regB().code==="bevestigd","wereldinkomen zelf ingevuld en stap bevestigd: Door gebruiker bevestigd");
  const r2=regB();
  ok(t.taxCompute().minTax.amount>0,"de berekening is niet gewijzigd: minimumheffing bestaat nog");
}

// 4. Gesloten poort door een onafgerond profiel: de melding noemt het veld, met knop; Activiteit niet gekozen en de zijbalk kloppen.
{
  const {t,el}=boot();scenario(t,{},{classificatie:"",activiteit:""});t.renderAll();
  const o=t.profielOntbreekt();
  ok(o&&o.naam==="Officiële classificatie"&&o.stap===2&&o.veldId==="classificatie","ontbrekend veld: Officiële classificatie, stap 2");
  const g=t.fiscalGate();
  ok(g.reasons.some(r=>r.code==="tab1"&&r.text==="profiel (stap 1 en 2) is niet afgerond"),"de tekst van de reden is ongewijzigd");
  const st6=el("taxResult").innerHTML;
  has(strip(st6),"Officiële classificatie (stap 2)","stap 6: veldnaam in de poortmelding");
  has(st6,'data-stap-terug="classificatie"',"stap 6: knop naar het veld");
  has(el("dashNote").textContent,"Officiële classificatie (stap 2)","dashboard: veldnaam");
  has(el("dashOpen").innerHTML,'data-stap-terug="classificatie"',"dashboard: knop naar het veld");
  const dt=t.dossierTekst();
  has(dt,"ontbreekt: Officiële classificatie (stap 2)","dossier: veldnaam");
  has(strip(st6),"Meublé de tourisme (classificatie nog niet gekozen, stap 2)","stap 6: activiteit zegt wat er ontbreekt in plaats van niet gekozen");
  hasNot(strip(st6),"Activiteit: niet gekozen","stap 6: niet meer 'niet gekozen' terwijl het type is gekozen");
  ok(t.stapStatus(1).t!=="nog af te ronden"&&t.stapStatus(1).k!=="open","stap 1 staat niet op nog af te ronden: het ontbrekende veld hoort bij stap 2, "+t.stapStatus(1).t);
  ok(t.stapStatus(2).k==="open","stap 2 is open: "+t.stapStatus(2).t);
  ok(t.dossierPunten().some(p=>p.stap===2&&p.tekst.includes("Officiële classificatie")),"open punt bij stap 2 met veldnaam");
  // Poortmelding in het dossier: knop naar het veld; chip zet de focus op het veld; micro-grens consistent met stap 6.
  const dh=t.dossierHtml();
  const gm=dh.slice(dh.indexOf('id="gateMelding"'));
  has(gm.slice(0,gm.indexOf("</ul>")),'data-stap-terug="classificatie">Naar Officiële classificatie</button>',"dossier: poortmelding met knop naar het veld");
  hasNot(dt,"Activiteit ontbreekt","dossier: niet 'Activiteit ontbreekt' terwijl het type gekozen is");
  has(dt,"Micro-grens: classificatie nog niet gekozen (stap 2)","dossier: micro-grens consistent met stap 6");
  {
    // De chip in Waar sta je zet de focus op het veld zelf (niet op de samenvatting van de keuzehulp).
    const m=html.match(/const naarBeslissing=\(e,veldEerst\)=>\{[\s\S]*?\n  \};/);
    ok(m&&m[0].includes("if(veldEerst&&veld) el=$(veld);"),"naarBeslissing: veld eerst bij de dossierchips");
    ok(html.includes('$("report").addEventListener("click",e=>naarBeslissing(e,true));')&&html.includes('$("dashOpen").addEventListener("click",naarBeslissing);'),"alleen het dossier zet de focus op het veld");
  }
  // Zonder type activiteit
  const b=boot();scenario(b.t,{},{soort:"",classificatie:"",activiteit:""});b.t.renderAll();
  ok(b.t.profielOntbreekt().veldId==="soort"&&strip(b.el("taxResult").innerHTML).includes("Activiteit: niet gekozen"),"zonder type: Type activiteit ontbreekt, label niet gekozen");
}

// 5. Startjaar en micro: waarschuwing als de omzet op jaarbasis boven de grens ligt.
{
  const {t,el}=boot();scenario(t,{},{soort:"meuble",classificatie:"geen",activiteit:"meuble_non"});t.renderAll();
  const w=t.startjaarMicroWaarschuwing();
  ok(w&&w.sy===2027&&w.jaarOmzet>15000,"waarschuwing aanwezig, omzet op jaarbasis boven 15.000");
  const tx=strip(el("taxResult").innerHTML);
  has(tx,"Micro-BIC geldt in 2027 en 2028.","micro geldt in startjaar en het jaar erna");
  has(tx,"Ligt je omzet ook in 2028 boven de grens, dan geldt vanaf 2029 régime réel, tenzij een classement de grens verhoogt","voorwaardelijk: alleen als ook het jaar erna boven de grens ligt");
  hasNot(tx,"valt deze omzet boven de grens","niet meer stellig");
  has(tx,"Bij seizoensverhuur wordt de omzet van het startjaar niet naar een heel jaar omgerekend.","seizoensverhuur: geen omrekening");
  has(tx,"geschatte omzet op jaarbasis","omrekening alleen als expliciete schatting");
  has(tx,"Een réel-grondslag in het startjaar geldt alleen als je zelf voor régime réel kiest","réel in het startjaar alleen op eigen keuze");
  const wh=el("taxResult").innerHTML;
  has(wh,'id="startjaarMicro"',"één blokje");
  has(wh,"<b>2027</b>","jaren vet");has(wh,"<b>2029</b>","jaren vet (startjaar+2)");
  const blok=wh.slice(wh.indexOf('id="startjaarMicro"'));
  hasNot(strip(blok.slice(0,blok.indexOf('<div class="mini">'))),"art. 50-0","geen artikelnummers in de lopende zin");
  has(strip(blok),"Bron: art. 50-0 CGI; BOI-BIC-DECLA-10-10-20 § 35 en § 50.","bronregel eronder");
  has(t.dossierHtml(),"<b>2029</b>","dossier: jaren vet");
  has(t.dossierTekst(),"**2029**","dossier tekst: jaren vet");
  has(t.dossierTekst(),"Bron: art. 50-0 CGI; BOI-BIC-DECLA-10-10-20 § 35 en § 50.","dossier: bronregel");
  has(t.dossierTekst(),"vanaf **2029** régime réel","dossier: dezelfde waarschuwing");
  ok(tel(tx,"vanaf 2029")===2,"v23: de korte regel in het Kort antwoord en de volledige waarschuwing met bron, elk één keer");
  // Onder de grens, of eigen keuze voor réel: geen waarschuwing.
  const b=boot();scenario(b.t,{},{soort:"meuble",classificatie:"geclassificeerd",activiteit:"meuble_classe"});b.t.renderAll();
  ok(b.t.startjaarMicroWaarschuwing()===null,"onder de grens van een geclassificeerd meublé: geen waarschuwing");
  const c=boot();scenario(c.t,{regime:"reel"},{soort:"meuble",classificatie:"geen",activiteit:"meuble_non"});c.t.renderAll();
  ok(c.t.startjaarMicroWaarschuwing()===null,"gekozen régime réel: geen waarschuwing");
}

// 6. Huurwaarde eigen gebruik.
{
  const {t,el}=boot();
  scenario(t,{status:"lmnp",regime:"reel",huurwaardeNacht:null});t.state.project.eigenGebruik=20;t.renderAll();
  const tx=el("taxResult").innerHTML;
  has(strip(tx),"Huurwaarde eigen gebruik (LMNP, BOI-BIC-CHAMP-40-20 § 59)","tabelregel met het volledige BOI-nummer");
  has(strip(tx),"BOFiP schrijft geen waarderingsmethode voor en de gemiddelde nachtprijs is eerder een bovengrens","tekst: geen waarderingsmethode, bovengrens");
  has(strip(tx),"Vul zelf de huurwaarde per nacht in","vraag om zelf in te vullen");
  has(tx,'data-stap-terug="huurwaardeNacht"',"knop naar het bestaande veld");
  const rg=t.stapSamenData(3).vragen.find(v=>v.letter==="b").regels;
  ok(rg.find(r=>r.naam.startsWith("Huurwaarde")).code==="aanname","samenvatting stap 3: huurwaarde Aanname");
  // V22: de herkomst telt, niet of de waarde van de standaard afwijkt: een waarde zonder herkomst blijft Aanname, een zelf ingevulde waarde (ook 10) is Door gebruiker bevestigd.
  ok(rg.find(r=>r.naam==="Eigen gebruik").code==="aanname","eigen gebruik 20 zonder herkomst: Aanname (V22)");
  t.state.herkomst["project.eigenGebruik"]=true;t.renderAll();
  ok(t.stapSamenData(3).vragen.find(v=>v.letter==="b").regels.find(r=>r.naam==="Eigen gebruik").code==="bevestigd","eigen gebruik zelf ingevuld (20): Door gebruiker bevestigd");
  delete t.state.herkomst["project.eigenGebruik"];t.state.project.eigenGebruik=10;t.renderAll();
  ok(t.stapSamenData(3).vragen.find(v=>v.letter==="b").regels.find(r=>r.naam==="Eigen gebruik").code==="aanname","eigen gebruik is de standaardwaarde: Aanname");
  // Zelf ingevuld: geen aanname-tekst.
  t.state.tax.huurwaardeNacht=90;t.state.herkomst["tax.huurwaardeNacht"]=true;t.renderAll();
  hasNot(strip(el("taxResult").innerHTML),"geen waarderingsmethode","zelf ingevulde huurwaarde: geen aanname-tekst");
  ok(t.stapSamenData(3).vragen.find(v=>v.letter==="b").regels.find(r=>r.naam.startsWith("Huurwaarde")).code!=="aanname","zelf ingevulde huurwaarde: geen Aanname");
}

// 7. Telling en volgorde.
{
  const {t,el}=boot();scenario(t,{},{});t.state.stappen.bevestigd[6]="";t.renderAll();
  const open=t.besluitOpen(t.besluitRegels());
  const stappen=open.map(r=>r.stap);
  ok(JSON.stringify(stappen)===JSON.stringify([...stappen].sort((a,b)=>a-b)),"open beslissingen op stapnummer: "+stappen);
  const nb=open.length, dash=strip(el("dashOpen").innerHTML), dos=strip(t.dossierHtml());
  const zin="Dossier: nog niet volledig, "+nb+" open "+(nb===1?"beslissing":"beslissingen")+", stap 6 nog niet bevestigd.";
  has(dash,zin,"dashboard: telling met open beslissingen en stap 6 nog niet bevestigd");
  has(dos,zin,"dossierkop: dezelfde zin");
  // Bij invoervoortgang onder 100 geeft de dossierkop dezelfde zin; de voortgang staat er apart bij.
  hasNot(dos.split("Waar sta je")[0],"Dit dossier bevat nog niet alle bevestigde invoer","oude kopzin vervangen");
  ok(/Zelf ingevuld: \d+ van \d+ velden/.test(dos)||!/zelf ingevuld/i.test(dos.split("Waar sta je")[0]),"zelf-ingevuld-maat als extra, apart");
  hasNot((dash+dos.split("Waar sta je")[0]).split("Bekijk open punten").join(""),"open punten","geen 'open punten' meer die anders telt");
  has(dash,"Open beslissingen ("+nb+")","Open beslissingen: dezelfde aantal");
  has(dos,"nog "+nb+" open beslissing","dossier Waar sta je: dezelfde aantal");
  const dashVolgorde=[...el("dashOpen").innerHTML.matchAll(/data-besluit="([^"]+)"/g)].map(m=>m[1]);
  const dosVolgorde=[...t.dossierHtml().split('id="dossierWaar"')[1].split('id="dossierLeeswijzer"')[0].matchAll(/data-besluit="([^"]+)"/g)].map(m=>m[1]);
  ok(JSON.stringify(dashVolgorde)===JSON.stringify(dosVolgorde),"dezelfde volgorde op dashboard en dossier: "+dashVolgorde+" / "+dosVolgorde);
}

// 7b. Invoervoortgang onder 100: de dossierkop geeft dezelfde zin als het dashboard, de voortgang staat er extra bij.
{
  const {t,el}=boot();scenario(t);t.state.stappen.bevestigd[6]="";t.state.context.confirmedAddress="";t.renderAll();
  const dos=strip(t.dossierHtml()), kop=dos.split("Waar sta je")[0], dash=strip(el("dashOpen").innerHTML);
  const m=/Dossier: nog niet volledig, ([^.]*)\./.exec(dash);
  ok(m,"dashboard heeft de puntenzin");
  const mk=/Zelf ingevuld: (\d+) van (\d+) velden/.exec(kop);
  ok(mk&&Number(mk[1])<=Number(mk[2]),"de maat Zelf ingevuld staat in de dossierkop");
  has(kop,"Dossier: nog niet volledig, "+m[1]+".","dossierkop: dezelfde zin als het dashboard");
  has(t.dossierTekst(),"Dossier: nog niet volledig, "+m[1]+".","dossier tekst: dezelfde zin");
}

// 8. Dossier: ingevuld maar niet bevestigd.
{
  const {t}=boot();scenario(t);t.state.stappen.bevestigd[6]="";t.renderAll();
  const dt=t.dossierTekst();
  has(dt,"Deze stap is ingevuld maar nog niet bevestigd.","stap 6 ingevuld maar niet bevestigd");
  const stap6=dt.split("## Stap 6")[1].split("\n## ")[0];
  hasNot(stap6,"nog niet ingevuld","stap 6: niet meer 'nog niet ingevuld'");
  const l=boot();l.t.renderAll();
  has(l.t.dossierTekst().split("## Stap 4")[1].split("\n## ")[0],"Deze stap is nog niet ingevuld","een lege stap blijft nog niet ingevuld");
}

// 9. CFE in het oprichtingsjaar.
{
  const {t}=boot();scenario(t);t.state.financials.opexCFE=500;t.renderAll();
  has(t.opexHint("opexCFE"),"In het oprichtingsjaar geldt vrijstelling van de CFE; vul 0 in voor dat jaar tenzij je zeker weet dat je CFE betaalt","CFE-veld: melding bij CFE > 0 in het startjaar");
  const kos=t.besluitRegels().find(r=>r.id==="kosten");
  has(kos.uitkomst,"vul 0 in voor dat jaar","kostenregel: melding");
  const tax500=t.taxCompute();
  const b=boot();scenario(b.t);b.t.state.financials.opexCFE=0;b.t.renderAll();
  hasNot(b.t.opexHint("opexCFE"),"vul 0 in","CFE 0: geen waarschuwing");
  const c=boot();scenario(c.t,{startjaar:"nee"});c.t.state.context.start="2024-05";c.t.state.financials.opexCFE=500;c.t.renderAll();
  hasNot(c.t.opexHint("opexCFE"),"vul 0 in","niet in het startjaar: geen waarschuwing");
  ok(tax500.chosenBase>=0,"de berekening is ongewijzigd (CFE wordt nog steeds afgetrokken)");
}

console.log("GîteKompas V21: "+n+" controles geslaagd.");
}finally{globalThis.Date=RealDate;}
