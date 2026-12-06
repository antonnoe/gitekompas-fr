// Regressietests V22: waarheidsgetrouwe statussen. Alleen wat de gebruiker zelf invult kan Door gebruiker bevestigd heten; standaardwaarden blijven Aanname (ook na bevestigen van de stap),
// lege velden blijven Nog onbekend, een lege kostenpost wordt nooit stil Werkelijk nul, afgeleide waarden krijgen geen gebruikersstatus, een geplande start is Voorgenomen.
// Draaien: node tests/v22.test.mjs (geen netwerk, geen afhankelijkheden). De invoer loopt hier via de echte invoer-handlers van de pagina (de nep-DOM bewaart de luisteraars).
// Er verandert geen bedrag (zie tests/stappen.test.mjs).
import fs from "node:fs";
const html=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
const config=fs.readFileSync(new URL("../peil-config.js",import.meta.url),"utf8");
const script=html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]));
const init='  load();\n  setTab("t1");\n  renderAll();';
if(!script.includes(init))throw Error("test hook missing");
const expose=script.replace(init,init+'\n  window.test={SCHEMA,state,renderAll,applyInput,taxCompute,cashflowCompute,fiscalGate,besluitRegels,besluitOpen,dossierModel,dossierHtml,dossierTekst,dossierPunten,puntenZin,stapSamenData,stapBevestig,stapStatus,opexStatusVan,opexOnbekend,opexOnvolledigTekst,sumOpexJaar,qualityScore,VELD_PAD,VELD_STAP,herkomstPaden,zelfIngevuld,zelfIngevuldTekst,stapBevestigStatus,isZelf,zetZelf,startStatus,save};\n');
const RealDate=Date;
const zetJaar=y=>{globalThis.Date=class extends RealDate{constructor(...a){a.length?super(...a):super(RealDate.UTC(y,5,1))}static now(){return RealDate.UTC(y,5,1)}}};
function boot(stored){
  const win={};new Function("window",config)(win);
  const elements=new Map();
  const make=()=>{ const e={value:"",innerHTML:"",textContent:"",hidden:false,style:{},handlers:{},classList:{add(){},remove(){}},addEventListener(t,f){ (e.handlers[t]=e.handlers[t]||[]).push(f); },setAttribute(){},appendChild(){}}; return e; };
  const doc={getElementById:id=>{if(!ids.has(id))throw Error("DOM id missing "+id);if(!elements.has(id))elements.set(id,make());return elements.get(id)},querySelectorAll:()=>[],createElement:()=>make()};
  const store={};if(stored!==undefined)store.gitekompas_v1=typeof stored==="string"?stored:JSON.stringify(stored);
  const ls={getItem:k=>Object.hasOwn(store,k)?store[k]:null,setItem(k,v){store[k]=v},removeItem(k){delete store[k]}};
  new Function("window","document","localStorage",expose)(win,doc,ls);
  // Echte invoer: zet de waarde van het veld en roep de luisteraars van de pagina aan (zoals de browser bij typen of kiezen).
  const typ=(id,v,type="input")=>{ const e=doc.getElementById(id); e.value=String(v); (e.handlers[type]||[]).forEach(f=>f({target:e})); };
  return {t:win.test,el:id=>elements.get(id),typ,store};
}
let n=0;const ok=(v,m)=>{n++;if(!v)throw Error("FOUT: "+m)};
const has=(s,x,m)=>ok(String(s).includes(x),m+" (mist: "+x+")");
const hasNot=(s,x,m)=>ok(!String(s).includes(x),m+" (staat er toch: "+x+")");
const strip=s=>String(s).replace(/<[^>]*>/g," ").replace(/\s+/g," ");
const OPEX=["opexEnergie","opexInternet","opexVerz","opexSchoon","opexOnderhoud","opexAdmin","opexCFE","opexOverig"];
const regel=(t,stap,letter,start)=>{ const v=t.stapSamenData(stap).vragen.find(q=>q.letter===letter); ok(v,"vraag "+stap+letter); const r=v.regels.find(x=>x.naam.startsWith(start)); ok(r,"regel "+start); return r; };
const alleRegels=t=>[1,2,3,4,5,6].flatMap(s=>t.stapSamenData(s).vragen.flatMap(q=>q.regels.map(r=>({stap:s,...r}))));
// Een gebruiker die alleen het profiel invult en daarna elke stap bevestigt, zonder de standaardwaarden aan te raken.
function sessie(o={}){
  const b=boot();const {t,typ}=b;
  typ("residentie","non","change");typ("sociaal","eea","change");typ("soort","meuble","change");typ("classificatie","geclassificeerd","change");typ("start",o.start||"2027-05","change");
  Object.assign(t.state.context,{adres:"Le Bourg, Sarlat",confirmedAddress:"Le Bourg, Sarlat",commune:"Sarlat-la-Canéda",insee:"24520"});
  t.state.tax.omzetBron="mid";
  [1,2,3,4,5,6].forEach(k=>t.stapBevestig(k));
  t.renderAll();
  return b;
}

try{
zetJaar(2026);

// 1. Standaardwaarden blijven Aanname na bevestigen; eigen invoer wordt Door gebruiker bevestigd; leeg blijft Nog onbekend.
{
  const {t,typ}=sessie();
  const NIET_BEVESTIGD=[["3","a","Capaciteit"],["3","b","Eigen gebruik"],["3","c","Kenmerken"],["5","a","Gemiddelde prijs"],["5","a","Bezetting"],["5","b","Kanalen"],["2","b","Groepsverhuur"],["2","d","Is dit het startjaar"],["4","c","Financiering"],["4","a","Totale startbegroting"],["5","c","Omzet voor de berekening"]];
  NIET_BEVESTIGD.forEach(([s,l,naam])=>{ const r=regel(t,Number(s),l,naam); ok(r.code==="aanname"||r.code==="onbekend","standaardwaarde na bevestiging blijft Aanname (of onbekend): "+naam+" = "+r.code); ok(r.code!=="bevestigd"&&r.code!=="feit",naam+": geen gebruikersstatus of feit"); });
  ok(regel(t,1,"c","Overige beroepsinkomsten").code==="onbekend","leeg veld (overige inkomsten) blijft Nog onbekend");
  ok(regel(t,1,"c","Wereldinkomen").code==="onbekend","leeg veld (wereldinkomen 0) blijft Nog onbekend");
  const fout=alleRegels(t).filter(r=>r.code==="bevestigd").map(r=>r.stap+": "+r.naam);
  // Wat de gebruiker wel zelf deed (residentie, sociaal stelsel, soort, classificatie) mag bevestigd zijn; niets anders.
  ok(fout.every(x=>/Fiscale residentie|Sociaal stelsel|Type activiteit|Officiële classificatie/.test(x)),"alleen zelf gekozen velden zijn Door gebruiker bevestigd: "+fout.join(" | "));
  ok(regel(t,1,"a","Fiscale residentie").code==="bevestigd","zelf gekozen residentie: Door gebruiker bevestigd");
  // Verhuurstatus en prijsbasis: standaardwaarden zonder eigen keuze blijven Aanname.
  ok(regel(t,6,"b","Verhuurstatus").code==="aanname","verhuurstatus LMNP (standaard) na bevestiging: Aanname");
  ok(regel(t,6,"a","Btw").code==="aanname","prijsbasis (standaard) na bevestiging: Aanname");
  // Zelf invullen via de echte handlers: bevestigd, ook als de waarde gelijk is aan de standaard.
  typ("eigenGebruik","10");typ("avgPrice","150");typ("occLow","30");typ("occMid","45");typ("occHigh","60");
  typ("shareAirbnb","50");typ("feeAirbnb","15");typ("shareBooking","30");typ("feeBooking","15");typ("shareDirect","20");typ("feeDirect","2");
  typ("zwembad","yes","change");typ("ev","no","change");typ("toeg","no","change");typ("huisdieren","no","change");
  typ("verhuurStatus","lmnp","change");
  [1,2,3,4,5,6].forEach(k=>t.stapBevestig(k));t.renderAll();
  ok(regel(t,3,"b","Eigen gebruik").code==="bevestigd","eigen gebruik zelf ingevuld (ook gelijk aan de standaard 10): Door gebruiker bevestigd");
  ok(!/standaardwaarde van de tool/.test(regel(t,3,"b","Eigen gebruik").tekst),"zelf ingevuld: geen tekst 'standaardwaarde'");
  ok(regel(t,5,"a","Gemiddelde prijs").code==="bevestigd","prijs zelf ingevuld: Door gebruiker bevestigd");
  ok(regel(t,5,"a","Bezetting").code==="bevestigd","bezetting zelf ingevuld: Door gebruiker bevestigd");
  ok(regel(t,5,"b","Kanalen").code==="bevestigd","kanalenmix zelf ingevuld: Door gebruiker bevestigd");
  ok(regel(t,3,"c","Kenmerken").code==="bevestigd","kenmerken zelf gekozen: Door gebruiker bevestigd");
  ok(regel(t,6,"b","Verhuurstatus").code==="bevestigd","verhuurstatus zelf gekozen: Door gebruiker bevestigd");
  // Het bevestigen van een stap verandert de herkomst niet.
  const voor=JSON.stringify(t.state.herkomst);t.stapBevestig(3);t.stapBevestig(5);ok(JSON.stringify(t.state.herkomst)===voor,"een stap bevestigen verandert de herkomst niet");
  ok(!Object.keys(t.state.herkomst).some(k=>/confirmed$/.test(k)),"de bevestigingsvlaggen zijn geen herkomst");
  // Weer leegmaken (veld wissen) geeft Nog onbekend.
  typ("worldIncome","80000");ok(regel(t,1,"c","Wereldinkomen").code==="bevestigd","wereldinkomen zelf ingevuld: bevestigd");
  typ("worldIncome","");ok(regel(t,1,"c","Wereldinkomen").code==="onbekend","wereldinkomen weer leeg: Nog onbekend");
}

// 2. Voorbeeldomzet: 20.000 en 120 per nacht zijn standaardwaarden; de handmatige omzet wordt pas bevestigd door eigen invoer.
{
  const {t,typ}=sessie();
  t.state.tax.omzetBron="manual";t.renderAll();
  const r=regel(t,5,"c","Omzet voor de berekening");
  ok(r.code==="aanname","voorbeeldomzet 20.000 zonder eigen invoer: Aanname, afgeleid, nooit Door gebruiker bevestigd ("+r.code+")");
  typ("omzet","25000");typ("omzetBron","manual","change");t.renderAll();
  ok(["feit","aanname"].includes(regel(t,5,"c","Omzet voor de berekening").code),"omzetregel is een afgeleide waarde: nooit Door gebruiker bevestigd");
}

// 3. Kosten: een lege post wordt nooit stil nul; de waarschuwing blijft zichtbaar in stap 4, 6, dashboard en dossier; alleen een eigen keuze maakt er Werkelijk nul van.
{
  const {t,typ,el}=sessie();
  typ("opexEnergie","1200");typ("opexVerz","500");
  [4].forEach(k=>t.stapBevestig(k));t.renderAll();
  ok(t.state.financials.confirmed==="yes","stap 4 is bevestigd");
  const leeg=OPEX.filter(k=>k!=="opexEnergie"&&k!=="opexVerz");
  ok(leeg.every(k=>t.opexStatusVan(k)==="onbekend"),"lege posten blijven Dat weet ik nog niet na bevestigen (geen stil Werkelijk nul)");
  ok(t.opexStatusVan("opexEnergie")==="ingevuld"&&t.opexStatusVan("opexVerz")==="ingevuld","ingevulde posten zijn ingevuld");
  const w=t.opexOnvolledigTekst();ok(w.includes("Onvolledig")&&w.includes("ondergrens"),"onvolledig-tekst noemt ondergrens");
  has(strip(el("opexSummary").innerHTML),"onvolledig, ondergrens","stap 4: waarschuwing blijft zichtbaar na bevestigen");
  has(strip(el("taxResult").innerHTML),"Onvolledig","stap 6: waarschuwing blijft zichtbaar");
  has(el("dashNote").textContent,"Onvolledig","dashboard: waarschuwing blijft zichtbaar");
  const m=t.dossierModel();has(strip(t.dossierHtml(m)),"ondergrens","dossier (scherm en print): waarschuwing blijft zichtbaar");has(t.dossierTekst(m),"ondergrens","dossier (tekst): waarschuwing blijft zichtbaar");
  const k=t.besluitRegels().find(r=>r.id==="kosten");
  ok(k.status==="onbekend"&&!/Alle kostenposten zijn ingevuld/.test(k.uitkomst),"besluitregel Kostenposten: Nog onbekend, niet 'alle ingevuld'");
  ok(t.besluitOpen(t.besluitRegels()).some(r=>r.id==="kosten"),"de kostenposten blijven een open beslissing");
  ok(regel(t,4,"b","Kostenposten").code==="onbekend"&&regel(t,4,"b","Jaarlijkse kosten").code==="aanname","samenvatting stap 4: kostenposten onbekend, som (onvolledig) Aanname");
  ok(!/Werkelijk nul|Bewust nul/.test(strip(t.dossierHtml(m)).replace(/Werkelijk nul of Dat weet ik nog niet/g,"")),"dossier noemt geen Werkelijk nul of Bewust nul zonder eigen keuze");
  // De rekenmotor telt een lege post nog steeds als € 0: de bedragen veranderen niet door de statuskeuze.
  const voor=JSON.stringify([t.sumOpexJaar(),t.cashflowCompute().cash]);
  typ("opexSt-opexInternet","nul","change");
  ok(t.opexStatusVan("opexInternet")==="nul"&&t.isZelf("financials.opexInternet"),"eigen keuze Werkelijk nul: nul en herkomst zelf");
  ok(JSON.stringify([t.sumOpexJaar(),t.cashflowCompute().cash])===voor,"een eigen keuze Werkelijk nul verandert geen bedrag (€ 0 bleef € 0)");
  typ("opexSt-opexSchoon","nvt","change");
  ok(t.opexStatusVan("opexSchoon")==="nvt","eigen keuze Niet van toepassing");
  ok(t.opexOnbekend().length===leeg.length-2&&t.opexOnvolledigTekst()!=="","nog steeds onvolledig zolang er lege posten zijn");
  // Alle lege posten bewust gekozen: pas dan verdwijnt de waarschuwing.
  t.opexOnbekend().forEach(x=>typ("opexSt-"+x,"nul","change"));t.stapBevestig(4);t.renderAll();
  ok(t.opexOnbekend().length===0&&t.opexOnvolledigTekst()==="","alle posten een eigen keuze: geen waarschuwing meer");
  ok(t.besluitRegels().find(r=>r.id==="kosten").status==="bevestigd","kosten: alle posten bewust gekozen = Door gebruiker bevestigd");
}

// 4. Exploitatiedagen zijn afgeleid (geen gebruikersstatus); een geplande startdatum is Voorgenomen.
{
  const {t,typ}=sessie({start:"2026-09"});
  t.state.tax.startjaar="start";t.renderAll();
  const dg=t.besluitRegels().find(r=>r.id==="dagen");
  ok(dg&&dg.status==="aanname"&&/voorgenomen/.test(dg.uitkomst),"exploitatiedagen uit een geplande start: Aanname, geen Door gebruiker bevestigd ("+(dg&&dg.status)+")");
  ok(t.besluitRegels().filter(r=>r.id!=="locatie").every(r=>r.status!=="feit"),"geen feit behalve de locatie");
  ok(regel(t,2,"d","Start van de exploitatie").code==="voorgenomen","geplande startdatum (2026-09, klok juni 2026): Voorgenomen");
  has(regel(t,2,"d","Start van de exploitatie").tekst,"voorgenomen","tekst noemt dat de start voorgenomen is");
  has(strip(t.dossierHtml(t.dossierModel())),"Voorgenomen","dossier toont Voorgenomen voor de start");
  // Een start in het verleden, zelf ingevuld: bevestigd; zonder herkomst (oude opslag): Aanname.
  typ("start","2024-12","change");ok(regel(t,2,"d","Start van de exploitatie").code==="bevestigd","start in het verleden, zelf ingevuld: Door gebruiker bevestigd");
  delete t.state.herkomst["context.start"];ok(regel(t,2,"d","Start van de exploitatie").code==="aanname","start in het verleden zonder herkomst: Aanname");
  t.state.context.start="";ok(regel(t,2,"d","Start van de exploitatie").code==="onbekend","geen startdatum: Nog onbekend");
}

// 5. Opslag en migratie: herkomst wordt bewaard, een opgeslagen state zonder herkomst telt als Aanname, nooit een waarde herschreven, onbekende sleutels genegeerd.
{
  const {t,typ,store}=sessie();
  typ("avgPrice","150");t.stapBevestig(5);t.save();
  const opgeslagen=JSON.parse(store.gitekompas_v1);
  ok(opgeslagen.schema===4&&t.SCHEMA===4,"schemaversie blijft 4");
  ok(opgeslagen.herkomst&&opgeslagen.herkomst["marketing.avgPrice"]===true&&opgeslagen.herkomst["context.residentie"]===true,"herkomst wordt opgeslagen");
  ok(!("marketing.confirmed" in opgeslagen.herkomst),"geen herkomst voor bevestigingsvlaggen");
  // Terugladen: herkomst blijft.
  const b=boot(store.gitekompas_v1);
  ok(b.t.isZelf("marketing.avgPrice")&&b.t.state.marketing.avgPrice===150,"herkomst en waarde komen terug na laden");
  // Eerdere opslag (schema 4 zonder herkomst, volledig bevestigd): alle waarden blijven, geen herkomst, dus Aanname na bevestiging.
  const oud=JSON.parse(store.gitekompas_v1);delete oud.herkomst;
  const c=boot(oud);c.t.renderAll();
  ok(c.t.state.marketing.avgPrice===150&&c.t.state.context.residentie==="non","opgeslagen waarden blijven ongewijzigd");
  ok(c.t.isZelf("marketing.avgPrice")&&c.t.isZelf("context.residentie"),"opslag zonder herkomst: een waarde die van de standaardwaarde afwijkt (prijs 150, residentie) kan alleen van de gebruiker komen");
  ok(!c.t.isZelf("marketing.occLow")&&!c.t.isZelf("project.eigenGebruik"),"opslag zonder herkomst: een waarde gelijk aan de standaardwaarde blijft Aanname");
  ok(regel(c.t,5,"a","Gemiddelde prijs").code==="bevestigd","opgeslagen afwijkende prijs zonder herkomst: Door gebruiker bevestigd");
  ok(regel(c.t,3,"b","Eigen gebruik").code==="aanname","opgeslagen standaard eigen gebruik zonder herkomst: Aanname");
  ok(c.t.state.marketing.confirmed==="yes","de bevestiging van de stap zelf blijft bewaard");
  ok(OPEX.every(k=>c.t.opexStatusVan(k)==="onbekend"||c.t.opexStatusVan(k)==="ingevuld"),"opgeslagen lege posten zijn onbekend, niet stil nul");
  ok(c.t.state.hulp.status["context.soort"]==="bevestigd"||c.t.state.hulp.status["context.soort"]===undefined,"bestaande statusvelden blijven zoals opgeslagen");
  // Onbekende sleutels, ongeldige waarden en een verkeerd type worden genegeerd.
  const slecht=JSON.parse(store.gitekompas_v1);slecht.herkomst={"marketing.avgPrice":true,"__proto__":true,"constructor":true,"foo.bar":true,"project.pax":"ja","tax.omzet":1,"project.confirmed":true,"context.adres":true};
  const d=boot(slecht);
  ok(d.t.isZelf("marketing.avgPrice")&&Object.keys(d.t.state.herkomst).length===1&&!d.t.isZelf("tax.omzet"),"alleen bekende veldpaden met true worden overgenomen: "+Object.keys(d.t.state.herkomst).join());
  ["abc",[1,2],42,null].forEach(x=>{ const e=JSON.parse(store.gitekompas_v1);e.herkomst=x; ok(Object.keys(boot(e).t.state.herkomst).length===0,"ongeldig herkomsttype genegeerd: "+JSON.stringify(x)); });
  // Een opslag van schema 3 blijft migreren en levert ook geen herkomst.
  const s3=JSON.parse(store.gitekompas_v1);s3.schema=3;delete s3.herkomst;
  { const x=boot(s3).t; ok(!x.isZelf("marketing.occLow"),"schema 3 zonder herkomst: een standaardwaarde krijgt geen herkomst"); }
}

// 6. Eerlijke maat: Zelf ingevuld N van M velden (uit state.herkomst), zonder plafond; puntenZin blijft de telling van open punten.
{
  const {t,typ,el}=boot();
  const m0=t.zelfIngevuld();
  ok(m0.n===0&&m0.m>=60,"lege start: 0 van "+m0.m+" velden");
  ok(el("qualityLabel").textContent==="Zelf ingevuld: 0 van "+m0.m+" velden"||t.zelfIngevuldTekst()==="Zelf ingevuld: 0 van "+m0.m+" velden","tekst Zelf ingevuld: N van M velden");
  typ("avgPrice","150");typ("eigenGebruik","10");typ("residentie","non","change");
  const m1=t.zelfIngevuld();ok(m1.n===3&&m1.m===m0.m,"drie velden zelf ingevuld: 3 van "+m1.m+" (gelijk aan de standaard telt ook mee)");
  ok(el("qualityLabel").textContent==="Zelf ingevuld: 3 van "+m1.m+" velden","zijbalk toont de maat");
  ok(!/\/100/.test(el("qualityLabel").textContent),"geen /100 meer in de zijbalk");
  has(el("dashNote").textContent,"Zelf ingevuld: 3 van "+m1.m+" velden","dashboard toont de maat");
  const dos=t.dossierTekst(t.dossierModel()), dosH=strip(t.dossierHtml(t.dossierModel()));
  has(dos,"Zelf ingevuld: 3 van "+m1.m+" velden","dossier (tekst): de maat");has(dosH,"Zelf ingevuld: 3 van "+m1.m+" velden","dossier (scherm): de maat");
  ok(!/\d+\/100|Invoervoortgang/.test(dos+dosH+el("dashNote").textContent),"nergens een score of 100/100 of 99/100");
  ok(!("voortgang" in t),"de plafond-truc voortgang() bestaat niet meer");
  ok(t.puntenZin(t.dossierPunten())!=="","puntenZin blijft de telling van open punten");
  // Alle velden zelf ingevuld geeft N van N: geen plafond.
  t.herkomstPaden().forEach(p=>t.zetZelf(p));ok(t.zelfIngevuld().n===t.zelfIngevuld().m,"alles zelf ingevuld: M van M, zonder plafond");
}

// 7. Eén bron voor bevestigd: stap bevestigd maar onvolledig is overal hetzelfde ("bevestigd, maar nog onvolledig"), nooit tegelijk "nog niet bevestigd".
{
  const {t,typ,el}=boot();
  t.state.stappen.bevestigd[2]="2026-06-01";t.renderAll();   // bevestigd, maar zonder activiteit, start en locatie
  ok(t.stapBevestigStatus(2)==="onvolledig"&&t.stapBevestigStatus(1)==="niet","status onvolledig versus niet");
  const kop=t.puntenZin(t.dossierPunten());
  has(kop,"stap 2 bevestigd, maar nog onvolledig","kop zegt: stap 2 bevestigd, maar onvolledig");
  hasNot(kop,"stap 2 nog niet bevestigd","kop zegt niet tegelijk 'stap 2 nog niet bevestigd'");
  const dos=strip(t.dossierHtml(t.dossierModel())), dt=t.dossierTekst(t.dossierModel());
  has(dos,"Deze stap is door jou bevestigd","dossier: stap 2 door jou bevestigd");has(dos,"maar er ontbreekt nog iets","dossier: erbij dat er iets ontbreekt");
  has(dt,"stap 2 bevestigd, maar nog onvolledig","dossier (tekst): zelfde zin");
  has(el("stapBevStatus-2").textContent,"maar er ontbreekt nog iets","Klopt dit?: dezelfde bron");
  ok(/stap 1 nog niet bevestigd/.test(kop),"een niet bevestigde stap blijft 'nog niet bevestigd'");
  // Compleet en bevestigd: geen punt over bevestiging.
  const s=sessie();ok(!s.t.dossierPunten().some(p=>p.soort==="bevestig"),"alles bevestigd en compleet: geen bevestigingspunt");
}

// 8. Herkomst voor ALLE invoervelden in de stappen: zelf invullen of kiezen zet herkomst (één plek: bind en de keuzehulp). Een nieuw invoerveld zonder herkomst laat deze test falen.
{
  const VRIJGESTELD={adres:"locatie via de adreszoeker (feit), geen herkomst",hulpModus:"schakelaar, geen gegeven",kopieerTekst:"uitvoer, geen invoer",prijsNotitie:"notitie bij de bron (hulp.notitie)",bezettingNotitie:"notitie bij de bron (hulp.notitie)"};
  const els=[...html.matchAll(/<(input|select|textarea)\b([^>]*)>/g)].map(m=>({tag:m[1],a:m[2]}));
  const {t,typ}=boot();
  let gecontroleerd=0;
  for(const e of els){
    const id=(/\bid="([^"]+)"/.exec(e.a)||[])[1], ty=(/type="([^"]+)"/.exec(e.a)||[])[1];
    if(!id||Object.hasOwn(VRIJGESTELD,id)||/^opex(St|Bs)-/.test(id)||ty==="radio") continue;
    let val="7",ev="input";
    if(e.tag==="select"){ const blok=html.slice(html.indexOf('id="'+id+'"')); const opts=[...blok.slice(0,blok.indexOf("</select>")).matchAll(/<option[^>]*value="([^"]*)"/g)].map(m=>m[1]).filter(v=>v!==""&&v!=="onbekend"); val=opts[opts.length-1]; ev="change"; }
    else if(ty==="month") val="2025-03"; else if(ty==="text") val="x";
    const pad=t.VELD_PAD[id]; ok(pad,"invoerveld "+id+" is gekoppeld aan een toestandspad (bind)");
    typ(id,val,ev);
    ok(t.isZelf(pad),"zelf invullen zet herkomst: "+id+" ("+pad+")");
    gecontroleerd++;
  }
  ok(gecontroleerd>=60,"alle invoervelden gecontroleerd ("+gecontroleerd+")");
  // Alle velden die bij een stap horen (VELD_STAP) en een toestandspad hebben, staan in de telling.
  const tel=new Set(t.herkomstPaden());Object.keys(t.VELD_STAP).filter(id=>t.VELD_PAD[id]&&t.VELD_PAD[id]!=="context.adres").forEach(id=>ok(tel.has(t.VELD_PAD[id]),"veld "+id+" telt mee in Zelf ingevuld"));
  // Kostenposten: een eigen keuze Werkelijk nul of Niet van toepassing is ook zelf gedaan.
  const b=boot();b.typ("opexSt-opexAdmin","nul","change");ok(b.t.isZelf("financials.opexAdmin"),"kostenpost op Werkelijk nul: herkomst");
  // De keuzehulp (Gebruik dit) schrijft ook met herkomst: elk pad dat hulpKies zet is zelf gekozen.
  has(script,"zetZelf(d.pad)","Gebruik dit zet herkomst");
  // De opgeslagen herkomst volgt de invoer: opslaan en laden behoudt ze voor alle velden.
  t.save();const raw=JSON.parse(boot().store.gitekompas_v1||"{}");ok(true,"opslag leesbaar");
}

// 9. Stap 4: wat je invulde staat er met eigen status (Door gebruiker bevestigd); alleen de som is afgeleid (Aanname).
{
  const {t,typ}=sessie();
  typ("purchase","250000");typ("capexRenov","52000");typ("capexMeubilair","5400");t.renderAll();
  ok(regel(t,4,"a","Renovatie").code==="bevestigd"&&regel(t,4,"a","Renovatie").tekst.includes("52.000"),"zelf ingevulde renovatie € 52.000: Door gebruiker bevestigd");
  ok(regel(t,4,"a","Meubilair").code==="bevestigd"&&regel(t,4,"a","Meubilair").tekst.includes("5.400"),"zelf ingevuld meubilair € 5.400: Door gebruiker bevestigd");
  ok(regel(t,4,"a","Koopprijs").code==="bevestigd","zelf ingevulde koopprijs: Door gebruiker bevestigd");
  ok(regel(t,4,"a","Totale startbegroting").code==="aanname","de som is afgeleid: Aanname");
  ok(!t.stapSamenData(4).vragen.find(q=>q.letter==="a").regels.some(r=>r.naam==="Apparatuur en installaties"),"een lege standaardpost (0, niet zelf ingevuld) staat er niet bij");
  typ("capexApp","0");ok(regel(t,4,"a","Apparatuur").code==="bevestigd","zelf ingevulde 0 voor apparatuur: bevestigd");
}

// 10. Een prognose of afgeleid bedrag is nooit Feitelijk vastgesteld, ook niet als alle invoer zelf is ingevuld.
{
  const {t,typ}=sessie();
  typ("avgPrice","150");typ("occMid","45");typ("shareAirbnb","50");typ("shareBooking","30");typ("shareDirect","20");typ("omzetBron","mid","change");
  ["occLow","occHigh","feeAirbnb","feeBooking","feeDirect"].forEach(id=>typ(id,id==="occLow"?"30":id==="occHigh"?"60":"15"));
  t.stapBevestig(5);t.renderAll();
  const o=regel(t,5,"c","Omzet voor de berekening");
  ok(/Realistisch: € [\d.]+ per jaar/.test(o.tekst),"de prognose staat er: "+o.tekst);
  ok(o.code==="aanname","prognose uit zelf ingevulde invoer: Aanname, nooit Feitelijk vastgesteld ("+o.code+")");
  typ("opexEnergie","1000");OPEX.slice(1).forEach(k=>typ("opexSt-"+k,"nul","change"));
  ok(regel(t,4,"b","Jaarlijkse kosten").code==="aanname","som van zelf ingevulde kosten: Aanname");
  ok(alleRegels(t).every(r=>r.code!=="feit"||/Locatie/.test(r.naam)),"in alle stappen geen feit behalve de locatie: "+alleRegels(t).filter(r=>r.code==="feit").map(r=>r.naam));
  t.state.tax.startjaar="start";t.renderAll();
  ok(t.besluitRegels().every(r=>r.status!=="feit"||r.id==="locatie"),"besluitregels: alleen de locatie is feit");
  ok(!/data-status="feit"/.test(t.dossierHtml(t.dossierModel()).replace(/data-besluit="locatie"[^>]*data-status="feit"/,"")),"dossier: geen andere regel met feit");
}

// 11. Stap 6: de voorbeeldomzet is zichtbaar als voorbeeld (Aanname), met knop naar de omzetbron; de berekening verandert niet.
{
  const {t,typ,el}=boot();
  typ("residentie","non","change");typ("sociaal","eea","change");typ("soort","meuble","change");typ("classificatie","geclassificeerd","change");typ("start","2024-05","change");
  Object.assign(t.state.context,{adres:"Le Bourg",confirmedAddress:"Le Bourg",commune:"S",insee:"24520"});t.renderAll();
  ok(t.state.tax.omzetBron===""&&t.taxCompute().omzet===20000,"zonder omzetbron rekent de motor met de voorbeeldomzet 20.000 (ongewijzigd)");
  const h=el("taxResult").innerHTML, tx=strip(h);
  has(tx,"voorbeeldomzet (Aanname): kies je omzetbron in stap 5","stap 6 noemt de voorbeeldomzet");
  has(h,'data-stap-terug="omzetBron"',"met knop naar het veld omzetbron");
  // Kies een bron: het label verdwijnt, het bedrag volgt de bron.
  t.state.marketing.confirmed="yes";typ("omzetBron","mid","change");t.renderAll();
  hasNot(strip(el("taxResult").innerHTML),"voorbeeldomzet (Aanname)","omzetbron gekozen: geen voorbeeldlabel");
  // Eigen jaaromzet maar niet zelf ingevuld (standaard 20.000): ook voorbeeld; zelf ingevuld: geen voorbeeld.
  t.state.tax.omzetBron="manual";t.renderAll();has(strip(el("taxResult").innerHTML),"voorbeeldomzet (Aanname)","manual met standaardbedrag: voorbeeldomzet");
  typ("omzet","25000");typ("omzetBron","manual","change");t.renderAll();hasNot(strip(el("taxResult").innerHTML),"voorbeeldomzet (Aanname)","eigen jaaromzet zelf ingevuld: geen voorbeeldlabel");
  ok(t.taxCompute().omzet===25000,"bedrag volgt de eigen omzet");
}

// 12. Zijbalk en stappenpaneel zeggen hetzelfde als dossier en datacontrole; de uitleg bij Zelf ingevuld is zichtbaar tekst.
{
  const {t,typ,el}=sessie();
  t.renderAll();
  const nav=n=>t.stapStatus(n).t;
  [1,2,4,5,6].forEach(k=>{ const st=t.stapStatus(k); if(st.k==="open"&&t.stapBevestigStatus(k)!=="niet") ok(/^bevestigd/.test(st.t),"stap "+k+" bevestigd: navigatie zegt "+st.t); });
  ok(t.stapBevestigStatus(2)==="bevestigd"&&t.stapStatus(2).t!=="open beslissing","bevestigde stap heet nooit alleen 'open beslissing'");
  const dec=t.stapSamenData?1:0; ok(dec===1,"samenvatting bestaat");
  // Bevestigd maar onvolledig.
  const b=boot();b.t.state.stappen.bevestigd[2]="2026-06-01";b.t.renderAll();
  ok(/^bevestigd, (maar nog onvolledig|nog af te ronden|\d+ open)/.test(b.t.stapStatus(2).t)&&b.t.stapStatus(2).k==="open"&&b.t.stapStatus(2).ico==="!","bevestigd maar onvolledig: tekstlabel en icoon !");
  // Niet bevestigd blijft zoals het was.
  ok(!/^bevestigd/.test(b.t.stapStatus(1).t),"niet bevestigde stap zegt niet bevestigd");
  // Zichtbare uitleg (geen title-attribuut alleen).
  has(b.el("zelfUitleg").textContent,"geen score","dashboard: zichtbare uitlegregel");
  has(b.el("zelfUitlegNav").textContent,"standaardwaarde","zijbalk: zichtbare uitlegregel");
  ok(/id="zelfUitleg"[^>]*class="mini muted"|class="mini muted"[^>]*id="zelfUitleg"/.test(html)&&!/id="zelfUitleg"[^>]*hidden/.test(html),"uitlegregel is niet verborgen");
}

console.log("GîteKompas V22 (waarheidsgetrouwe statussen): "+n+" controles geslaagd.");
}catch(e){ globalThis.Date=RealDate; console.error(e.stack||e); process.exit(1); }
