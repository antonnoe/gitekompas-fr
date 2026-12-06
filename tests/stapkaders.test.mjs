// Regressietests pakket 2: stapkaders en stapbevestiging. Per stap 1 tot en met 6 vier vaste delen (Dit gaan we doen, vragen, Dit hebben we gedaan, Klopt dit?),
// één bevestiging per stap (state.stappen voor 1, 2 en 6; de bestaande vlaggen voor 3, 4 en 5), terugzetten met één melding, schema 4 met migratie.
// Draaien: node tests/stapkaders.test.mjs (geen netwerk, geen afhankelijkheden). Verwachtingen zijn met de hand bepaald.
import fs from "node:fs";
const html=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
const config=fs.readFileSync(new URL("../peil-config.js",import.meta.url),"utf8");
const script=html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]));
const init='  load();\n  setTab("t1");\n  renderAll();';
if(!script.includes(init))throw Error("test hook missing");
const expose=script.replace(init,init+'\n  window.test={STAPPEN,SCHEMA,state,renderAll,applyInput,fiscalGate,besluitRegels,statusBadgeCode,stapBevestig,stapBevestigd,stapKlaar,stapStatus,stapMelding,stapSamenHtml,hasTab1,hasTab2,hasTab3};\n');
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

// 1. De vier vaste delen per stap, in vaste volgorde; stap 0 en 7 hebben ze niet.
{
  for(let nr=1;nr<=6;nr++){
    const d=sectie(nr);
    const i=[d.indexOf("Dit gaan we doen"),d.indexOf('<h2 class="vraagkop">a. '),d.indexOf("Dit hebben we gedaan"),d.indexOf("Klopt dit?")];
    ok(i.every(x=>x>=0)&&i.every((x,k)=>k===0||x>i[k-1]),"stap "+nr+": Dit gaan we doen, vragen, Dit hebben we gedaan en Klopt dit? in die volgorde");
    ok(d.includes('id="stapDoel-'+nr+'"')&&d.includes('id="stapSamenv-'+nr+'"')&&d.includes('id="stapMelding-'+nr+'"'),"stap "+nr+": doel, samenvatting en meldingsplek");
    ok(new RegExp('<button type="button" class="btn btn-primary" id="stapJa-'+nr+'" data-stap-ja="'+nr+'">Ja, volgende stap</button>').test(d)&&new RegExp('id="stapWijzig-'+nr+'" data-stap-wijzig="'+nr+'">Wijzig</button>').test(d),"stap "+nr+": Ja, volgende stap en Wijzig");
    ok((d.match(/<h2 class="vraagkop">[a-d]\. /g)||[]).length>=3,"stap "+nr+": genummerde vragen met kop");
    ok(d.lastIndexOf('<h2 class="vraagkop">')>d.indexOf("Dit hebben we gedaan"),"stap "+nr+": Klopt dit? sluit de stap af");
  }
  for(const nr of [0,7]) ok(!sectie(nr).includes("Dit hebben we gedaan")&&!sectie(nr).includes("Klopt dit?"),"stap "+nr+": geen stapkaders");
  for(const id of ["projectConfirmed","costsConfirmed","marketingConfirmed"]) ok(!html.includes('id="'+id+'"')&&!html.includes('"'+id+'"'),"de aparte bevestigingskeuze "+id+" bestaat niet meer (één bevestiging per stap)");
  const {t}=boot();
  for(let nr=1;nr<=6;nr++){
    const doel=t.STAPPEN[nr].doel;
    ok(doel.length>20&&(doel.match(/[.!?](\s|$)/g)||[]).length===1,"stap "+nr+": Dit gaan we doen is één zin: "+doel);
    ok(!/—/.test(doel)&&!/—/.test(t.STAPPEN[nr].controle),"stap "+nr+": geen lang streepje");
  }
  // De kop van het voorblad is de exacte productnaam.
  ok(/<h1 id="stap-0-kop"[^>]*>GîteKompas – Van eerste idee tot succesvolle exploitatie<\/h1>/.test(html),"h1 van stap 0 is de exacte productnaam");
  ok(!/—/.test(html),"geen lange streepjes in de pagina");
  ok(!/\b[Tt]ab \d\b/.test(html),"geen verwijzingen naar Tab N meer in de pagina");
}

// 2. Eén bevestiging per stap: 1, 2 en 6 in state.stappen, 3 tot en met 5 via de bestaande vlaggen.
{
  const {t}=boot();
  ok(t.state.stappen&&JSON.stringify(Object.keys(t.state.stappen.bevestigd))==='["1","2","6"]'&&[1,2,6].every(k=>t.state.stappen.bevestigd[k]===""),"state.stappen.bevestigd: alleen 1, 2 en 6, standaard leeg");
  ok(t.SCHEMA===4,"schemaversie 4");
  ok([1,2,3,4,5,6].every(k=>!t.stapBevestigd(k)),"niets is bevestigd bij een lege start");
  t.stapBevestig(1);ok(/^\d{4}-\d{2}-\d{2}$/.test(t.state.stappen.bevestigd[1])&&t.stapBevestigd(1),"stap 1: ISO-datum");
  t.stapBevestig(2);t.stapBevestig(6);ok(t.stapBevestigd(2)&&t.stapBevestigd(6),"stap 2 en 6");
  t.stapBevestig(3);ok(t.state.project.confirmed==="yes"&&t.stapBevestigd(3),"stap 3: project.confirmed");
  t.stapBevestig(4);ok(t.state.financials.confirmed==="yes","stap 4: financials.confirmed");
  t.stapBevestig(5);ok(t.state.marketing.confirmed==="yes","stap 5: marketing.confirmed");
  ok(t.stapBevestig(0)===false&&t.stapBevestig(7)===false&&t.stapBevestig(9)===false,"stap 0, 7 en onbekend hebben geen bevestiging");
  // De bevestiging zelf wordt nooit geweigerd, ook niet bij een leeg profiel (zachte poorten).
  const e=boot();e.t.stapBevestig(1);ok(e.t.stapBevestigd(1),"Ja kan altijd");
  ok(!e.t.stapKlaar(1),"maar een lege stap 1 is niet klaar (ook niet bevestigd)");
}

// 3. Terugzetten na een inhoudelijke wijziging: één zichtbare melding, alleen bij de overgang, nooit stil.
{
  const {t,el}=boot();volledig(t);t.renderAll();
  [1,2,6].forEach(k=>t.stapBevestig(k));t.renderAll();
  ok([1,2,3,4,5,6].every(k=>t.stapBevestigd(k)),"basis: alles bevestigd");
  ok(Object.keys(t.stapMelding).length===0&&el("stapMelding-1").style.display==="none","basis: geen melding");
  // Stap 1: residentie wijzigen.
  t.applyInput("context","residentie","non");t.renderAll();
  ok(!t.stapBevestigd(1)&&t.state.stappen.bevestigd[1]==="","stap 1: bevestiging gewist na wijziging van de residentie");
  ok(t.stapBevestigd(2)&&t.stapBevestigd(6),"andere stappen blijven bevestigd");
  const m1=t.stapMelding[1];
  ok(m1&&m1.reden==="Je hebt fiscale residentie gewijzigd na je bevestiging; controleer en bevestig opnieuw."&&m1.knop==="Terug naar fiscale residentie"&&m1.veld==="residentie","melding met reden en knop terug");
  ok(el("stapMelding-1").style.display==="block"&&el("stapMelding-1").innerHTML.includes("Teruggezet:")&&el("stapMelding-1").innerHTML.includes('data-stap-terug="residentie"')&&el("stapMelding-1").innerHTML.includes("Terug naar fiscale residentie"),"de melding staat zichtbaar op de plek van Klopt dit?");
  ok(el("stapBevStatus-1").textContent==="Deze stap is nog niet bevestigd.","status onder Klopt dit?");
  t.applyInput("context","residentie","unknown");t.applyInput("context","sociaal","eea");
  ok(t.stapMelding[1]===m1,"alleen bij de overgang: een tweede wijziging maakt geen nieuwe melding");
  ok(t.stapStatus(1).k==="open"&&t.stapStatus(1).t==="teruggezet, controleer","navigatiestatus ! teruggezet");
  t.stapBevestig(1);t.renderAll();
  ok(t.stapBevestigd(1)&&!Object.hasOwn(t.stapMelding,1)&&el("stapMelding-1").style.display==="none","opnieuw bevestigen haalt de melding weg");
  ok(/^Je hebt deze stap bevestigd op \d+ \w+ \d{4}\.$/.test(el("stapBevStatus-1").textContent),"status: bevestigd op een datum: "+el("stapBevStatus-1").textContent);
  // Stap 2 en 6 via hun velden.
  t.applyInput("context","start","2025-03");ok(!t.stapBevestigd(2)&&/start van de exploitatie/.test(t.stapMelding[2].reden),"stap 2: wijziging van de start zet terug");
  t.applyInput("tax","regime","micro");ok(!t.stapBevestigd(6)&&/verhuurstatus en regime/.test(t.stapMelding[6].reden),"stap 6: wijziging van het regime zet terug");
  // Stap 3, 4 en 5 volgen de bestaande regels.
  t.stapBevestig(3);t.stapBevestig(4);t.stapBevestig(5);
  t.applyInput("financials","opexAdmin",500);
  ok(t.state.financials.confirmed==="no"&&t.stapMelding[4]&&/jaarlijkse kosten \(OPEX\)/.test(t.stapMelding[4].reden),"stap 4: een kostenpost zet terug met melding");
  t.applyInput("project","unitCount",2);
  ok(t.state.project.confirmed==="no"&&t.state.marketing.confirmed==="no"&&t.stapMelding[3]&&t.stapMelding[5]&&/gewijzigd in stap 3/.test(t.stapMelding[5].reden)&&t.stapMelding[5].knop==="Controleer stap 5","stap 3: eenheden zetten stap 3 en (kruisreset) stap 5 terug, elk met een melding");
  t.stapBevestig(5);
  t.applyInput("marketing","prijsBron","eigen_historie");t.applyInput("marketing","bezettingBron","aanname");
  ok(t.stapBevestigd(5)&&!Object.hasOwn(t.stapMelding,5),"de bron van prijs en bezetting zet stap 5 niet terug (bestaande regel)");
  t.applyInput("marketing","avgPrice",150);
  ok(!t.stapBevestigd(5)&&/gemiddelde prijs|prijs en bezetting/.test(t.stapMelding[5].reden),"een prijs zet stap 5 terug");
  // Een wijziging terwijl niets bevestigd is, geeft geen melding.
  const v=boot();v.t.applyInput("context","residentie","fr");ok(Object.keys(v.t.stapMelding).length===0,"zonder bevestiging geen melding");
}

// 4. stapKlaar en stapStatus gebruiken de echte bevestigingen; fiscalGate() blijft ongewijzigd.
{
  const {t}=boot();volledig(t);t.renderAll();
  const codes=()=>t.fiscalGate().reasons.map(r=>r.code).join();
  ok(t.fiscalGate().ok,"basis: poort open zonder stapbevestiging van 1, 2 en 6 (geen dubbele bevestiging)");
  ok(t.stapStatus(3).k==="klaar"&&t.stapStatus(1).k==="nog"&&t.stapStatus(1).t==="bezig, nog niet bevestigd","bevestigd en niet bevestigd zijn verschillend zichtbaar");
  [1,2,6].forEach(k=>t.stapBevestig(k));
  ok(t.fiscalGate().ok&&codes()==="","bevestigen van 1, 2 en 6 verandert de poort niet");
  t.state.stappen.bevestigd[1]="";ok(codes()==="","wissen van de bevestiging van stap 1 sluit de poort niet");
  t.stapBevestig(1);
  ok([1,2,3,4,5].every(k=>t.stapKlaar(k)),"stap 1 tot en met 5 klaar bij een volledig bevestigd profiel");
  ok(t.stapStatus(3).t==="bevestigd","tekstlabel bevestigd");
  ok(t.stapStatus(7).k==="open"&&t.stapStatus(7).t==="nog niet volledig","V18: stap 7 is niet compleet zolang er open beslissingen zijn, ook als stap 1 tot en met 6 klaar zijn");
  t.state.hulp.status["tax.depPct"]="bevestigd";t.applyInput("marketing","prijsBron","aanname");t.applyInput("marketing","bezettingBron","aanname");t.renderAll();
  ok(t.stapStatus(7).k==="klaar"&&t.stapStatus(7).t==="compleet","stap 7 is compleet zodra stap 1 tot en met 6 klaar zijn en er niets open is");
  t.state.stappen.bevestigd[6]="";ok(t.stapStatus(7).k==="nog","stap 7 is niet compleet zonder bevestigde stap 6");t.stapBevestig(6);
  t.state.tax.btwBasis="incl";ok(t.fiscalGate().reasons.some(r=>r.code==="btw"),"btw incl. sluit de poort");
  ok(t.stapStatus(5).k==="open","een gate-reden van stap 5 geeft ! ondanks bevestiging");
}

// 5. Dit hebben we gedaan: statuslabels uit besluitRegels() en besluitStatusVeld, geen tweede waarheid.
{
  const {t,el}=boot();volledig(t);t.state.hulp.status["context.residentie"]="bevestigd";t.state.hulp.status["context.sociaal"]="aanname";t.renderAll();
  const s1=el("stapSamenv-1").innerHTML;
  const regels=t.besluitRegels();
  const rij=id=>regels.find(r=>r.id===id);
  has(s1,"Fiscale residentie","stap 1: residentie genoemd");
  has(s1,t.statusBadgeCode(rij("c").status),"stap 1: statuslabel van residentie komt uit besluitRegels");
  has(s1,t.statusBadgeCode(rij("d").status),"stap 1: statuslabel van het sociaal stelsel komt uit besluitRegels");
  has(strip(s1),"Onder Frans stelsel","stap 1: antwoord in gewone woorden");
  hasNot(s1,">fr<","geen ruwe waarde");
  ok(rij("c").uitkomst==="FR-resident"&&rij("d").uitkomst==="Onder Frans stelsel"&&rij("e").uitkomst==="LMNP (niet-beroepsmatig)","de uitkomst van een beslissing is de waarde zelf (voorheen de index van de waarde)");
  for(const nr of [1,2,4,5,6]){
    const q=t.STAPPEN[nr].vragen.flatMap(x=>x.rijen||[]);
    for(const id of q){
      const r=rij(id);if(!r){ok(id==="dagen","rij "+id+" bestaat in besluitRegels (dagen alleen met proratie)");continue}
      has(el("stapSamenv-"+nr).innerHTML,t.statusBadgeCode(r.status),"stap "+nr+": rij "+id+" met het statuslabel uit besluitRegels");
    }
  }
  // Open beslissingen en gate-redenen van de stap staan bovenaan.
  const leeg=boot();leeg.t.renderAll();
  const s6=leeg.el("stapSamenv-6").innerHTML;
  ok(s6.startsWith('<div class="alert warn stap-open"><strong>Nog open in deze stap:</strong>'),"stap 6: open beslissingen bovenaan");
  ok(leeg.el("stapSamenv-2").innerHTML.includes("Niet vastgesteld:")&&leeg.el("stapSamenv-2").innerHTML.indexOf("Niet vastgesteld:")<leeg.el("stapSamenv-2").innerHTML.indexOf("sam-kop"),"stap 2: gate-reden bovenaan");
  ok(leeg.el("stapSamenv-4").innerHTML.includes("Nog onbekend"),"lege stap 4: Nog onbekend");
  // Velden zonder eigen status: Aanname voor bevestiging. V22: ook ná bevestiging blijft een standaardwaarde Aanname; alleen wat de gebruiker zelf invulde (herkomst) wordt Door gebruiker bevestigd.
  const b=boot();volledig(b.t);b.t.state.project.confirmed="no";b.t.renderAll();
  has(b.el("stapSamenv-3").innerHTML,b.t.statusBadgeCode("aanname"),"stap 3 niet bevestigd: Aanname");
  b.t.stapBevestig(3);b.t.renderAll();
  has(b.el("stapSamenv-3").innerHTML,b.t.statusBadgeCode("aanname"),"stap 3 bevestigd, maar niet zelf ingevuld: blijft Aanname (V22)");
  hasNot(b.el("stapSamenv-3").innerHTML,b.t.statusBadgeCode("bevestigd"),"stap 3: geen Door gebruiker bevestigd zonder eigen invoer (V22)");
  ["unitCount","pax","kamers","badkamers","jaarrond","eigenGebruik","zwembad","ev","toeg","huisdieren"].forEach(k=>{ b.t.state.herkomst["project."+k]=true; });b.t.renderAll();
  has(b.el("stapSamenv-3").innerHTML,b.t.statusBadgeCode("bevestigd"),"stap 3 bevestigd en zelf ingevuld: Door gebruiker bevestigd");
  has(strip(b.el("stapSamenv-3").innerHTML),"1 verhuureenheid, 4 personen, 2 kamers, 1 badkamer","stap 3: capaciteit");
  // Alle teksten in de samenvattingen zijn geëscaped en zonder ruwe waarden.
  for(let nr=1;nr<=6;nr++) ok(!/(?<![\w-])(unknown|patrimoine|undefined|NaN|\[object)(?![\w-])/.test(strip(b.el("stapSamenv-"+nr).innerHTML)),"stap "+nr+": geen ruwe waarden in de samenvatting");
  has(strip(b.el("stapSamenv-2").innerHTML),"december 2024","stap 2: startmaand in woorden");
}

// 6. Opslag: schema 4, whitelist, migratie van schema 3 en 2 (kopie onder gitekompas_v1_schema3, afgeleide bevestigingen).
{
  const basis=(over={})=>({schema:3,context:{residentie:"fr",sociaal:"fr",activiteit:"meuble_classe",soort:"meuble",classificatie:"geclassificeerd",start:"2024-12",adres:"test",confirmedAddress:"test",commune:"test",insee:"12345"},
    project:{confirmed:"yes",eigenGebruik:0,unitCount:1},financials:{confirmed:"yes",opexEnergie:1000},tax:{omzetBron:"mid",regime:"reel",omzetVorig:10000,householdScope:"yes",socialMode:"patrimoine",startjaar:"nee",btwBasis:"excl"},
    marketing:{confirmed:"yes",avgPrice:100,occMid:40,occLow:20,occHigh:60,shareAirbnb:100,shareBooking:0,shareDirect:0,feeAirbnb:10,blockDays:0},hulp:{status:{"tax.btwBasis":"bevestigd"}},...over});
  const raw=JSON.stringify(basis());
  const m=boot(raw);
  ok(m.store.gitekompas_v1_schema3===raw,"migratie: ruwe kopie onder gitekompas_v1_schema3");
  ok(JSON.parse(m.store.gitekompas_v1).schema===4&&JSON.parse(m.store.gitekompas_v1).stappen.bevestigd,"opgeslagen toestand heeft schema 4 en stappen");
  ok(m.t.stapBevestigd(1)&&m.t.stapBevestigd(2)&&m.t.stapBevestigd(3)&&m.t.stapBevestigd(4)&&m.t.stapBevestigd(5),"bestaande vlaggen blijven; stap 1 en 2 afgeleid: een terugkerende gebruiker hoeft niet opnieuw te bevestigen");
  ok(m.t.fiscalGate().ok===(m.t.stapBevestigd(6)),"stap 6 afgeleid als de poort open is: "+m.t.fiscalGate().ok);
  has(m.el("storeNotice").innerHTML,"De tool werkt nu in stappen","lichte melding bij schema 3");
  hasNot(m.el("storeNotice").innerHTML,"Je eerdere gegevens zijn geladen; bevestig ze opnieuw","niet de V1-melding bij schema 3");
  const again=boot(m.store.gitekompas_v1,{gitekompas_v1_schema3:raw});
  ok(again.el("storeNotice").hidden===true&&again.t.stapBevestigd(1),"melding komt eenmalig; bevestiging blijft bewaard");
  const oud=boot(raw,{gitekompas_v1_schema3:"EERDER"});ok(oud.store.gitekompas_v1_schema3==="EERDER","een bestaande kopie wordt nooit overschreven");
  // Niet afgeleid wat niet klaar was.
  const half=boot(basis({context:{residentie:"fr",sociaal:"fr",activiteit:"meuble_classe",soort:"meuble",classificatie:"geclassificeerd",start:"2024-12"}}));
  ok(half.t.stapBevestigd(1)&&!half.t.stapBevestigd(2)&&!half.t.stapBevestigd(6),"zonder bevestigde locatie geen afgeleide stap 2 en 6");
  // Schema 2: ook afgeleid, met de keuzehulpmelding.
  const v2=boot(basis({schema:2}));has(v2.el("storeNotice").innerHTML,"Er zijn keuzehulpen toegevoegd","schema 2: keuzehulpmelding");ok(v2.t.stapBevestigd(1),"schema 2: afgeleid");
  // Schema 1 (geen schemaveld): niet afgeleid, wel de kopie en de V1-melding.
  const v1=basis();delete v1.schema;const w=boot(v1);
  ok(!w.t.stapBevestigd(1)&&w.store.gitekompas_v1_schema3&&w.el("storeNotice").innerHTML.includes("bevestig ze opnieuw"),"schema 1: geen afgeleide bevestiging, wel kopie en melding");
  // Schema 4: geen kopie, bevestigingen geladen; whitelist.
  const s4=boot(basis({schema:4,stappen:{bevestigd:{1:"2026-11-05",2:"<img onerror=x>",3:"2026-01-01",6:"2026-13-45x",__proto__:{1:"2026-01-01"}}}}));
  ok(s4.t.state.stappen.bevestigd[1]==="2026-11-05"&&s4.t.state.stappen.bevestigd[2]===""&&s4.t.state.stappen.bevestigd[6]==="","schema 4: alleen geldige ISO-datums voor 1, 2 en 6");
  ok(!Object.hasOwn(s4.t.state.stappen.bevestigd,3)&&!Object.hasOwn(s4.store,"gitekompas_v1_schema3"),"schema 4: onbekende stappen genegeerd en geen kopie");
  ok(boot(basis({schema:4,stappen:"x"})).t.state.stappen.bevestigd[1]==="","stappen als tekst wordt genegeerd");
  ok(boot(basis({schema:4,stappen:{bevestigd:[1,2]}})).t.state.stappen.bevestigd[1]==="","bevestigd als lijst wordt genegeerd");
}

console.log("GîteKompas stapkaders: "+n+" controles geslaagd.");
}finally{globalThis.Date=RealDate;}
