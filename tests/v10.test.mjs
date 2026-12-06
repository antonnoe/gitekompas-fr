// Regressietests V10 (WP3 en WP4): keuzehulp E (LMNP of LMP via lmpAfleiding), regimevergelijking micro-BIC en réel (hulp F) met identieke aannames,
// neutrale adviseRegime-tekst en kostenchecklist (onbekend, niet van toepassing, werkelijk nul; één plek voor per eenheid versus totaal).
// Draaien: node tests/v10.test.mjs (geen netwerk, geen afhankelijkheden). Verwachtingen zijn met de hand berekend.
import fs from "node:fs";
const html=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
const config=fs.readFileSync(new URL("../peil-config.js",import.meta.url),"utf8");
const script=html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]));
const init='  load();\n  setTab("t1");\n  renderAll();';
if(!script.includes(init))throw Error("test hook missing");
const expose=script.replace(init,init+'\n  window.test={HULP_CALC,HULP,HULP_WIDGETS,state,renderAll,applyInput,taxCompute,socialCompute,lmpCheck,lmpAfleiding,fiscalGate,runAs,hulpUitkomst,hulpUitkomstHtml,hulpHtml,hulpKies,hulpWerk,hulpCond,adviseRegime,regimeVergelijking,regimeVergelijkingHtml,REGIME_KANTTEKENINGEN,OPEX_SLEUTELS,opexPost,opexStatusVan,opexBasisVan,opexOnbekend,opexOnvolledigTekst,zetOpexStatus,zetOpexBasis,sumOpexJaar,sumOpex,cashflowCompute,GK};');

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
  win.test.el=id=>elements.get(id);
  return {t:win.test,el:id=>elements.get(id),store};
}
let n=0;const ok=(v,m)=>{n++;if(!v)throw Error("FOUT: "+m)};
const sec=(h,id)=>{const a=h.indexOf('id="'+id+'"'),b=h.indexOf('<!--/'+id+'-->');if(a<0||b<a)throw Error('sectie ontbreekt: '+id);return h.slice(a,b);};
const near=(a,b,m,tol=0.01)=>ok(typeof a==="number"&&Math.abs(a-b)<=tol,m+" (kreeg "+a+", verwacht "+b+")");
const has=(s,x,m)=>ok(String(s).includes(x),m+" (mist: "+x+")");
const hasNot=(s,x,m)=>ok(!String(s).includes(x),m+" (staat er toch in: "+x+")");
const strip=s=>String(s).replace(/<[^>]*>/g,"").replace(/&amp;/g,"&").replace(/&#39;|&#x27;|&#039;/g,"'");

// Volledig bevestigd profiel (klok 2026): 365 dagen x 40% = 146 nachten x 100 = 14.600 omzet, kanaalkosten 10%, kosten 1.000. Geclassificeerd: micro-basis 7.300.
const volledig=(t,o={})=>{
  const {res="fr",soort="meuble",klas="geclassificeerd",regime="micro",units=1}=o;
  t.applyInput("context","soort",soort);if(soort==="meuble")t.applyInput("context","classificatie",klas);
  Object.assign(t.state.context,{residentie:res,sociaal:"fr",start:"2024-12",adres:"test",confirmedAddress:"test",commune:"test",insee:"12345"});
  Object.assign(t.state.project,{confirmed:"yes",eigenGebruik:0,unitCount:units});
  Object.assign(t.state.financials,{confirmed:"yes",opexEnergie:1000});
  // V22: een lege kostenpost blijft Dat weet ik nog niet, ook na bevestiging. Dit profiel zet elke andere post bewust op Werkelijk nul (eigen keuze), zodat het een volledig profiel zonder open punten blijft.
  if(!o.zonderPostKeuze) ["opexInternet","opexVerz","opexSchoon","opexOnderhoud","opexAdmin","opexCFE","opexOverig"].forEach(k=>{ t.state.financials.opexStatus[k]="nul"; });
  Object.assign(t.state.marketing,{confirmed:"yes",avgPrice:100,occMid:40,occLow:20,occHigh:60,shareAirbnb:100,shareBooking:0,shareDirect:0,feeAirbnb:10,blockDays:0});
  Object.assign(t.state.tax,{omzetBron:"mid",regime,omzetVorig:10000,householdScope:"yes",socialMode:"patrimoine",startjaar:"nee",btwBasis:"excl"});
};
const W0=t=>Object.keys(t.hulpWerk).forEach(k=>delete t.hulpWerk[k]);
const antwoord=(t,id,o)=>{W0(t);Object.entries(o).forEach(([q,v])=>{t.hulpWerk[id+"."+q]=v;});return t.hulpUitkomst(id);};
const dg=u=>u.doorgifte.map(d=>d.pad+"="+d.waarde).join(",");
// Handmatige omzet (eigen invoer) zodat de LMP-drempel (Peil) in beeld komt.
const omzetZet=(t,v)=>{Object.assign(t.state.tax,{omzetBron:"manual",omzet:v,kanaalKosten:0});};

try{
zetJaar(2026);

// 1. Structuur: hulp E en F, mounts, whitelist, geen getallen in voorwaarden, geen tweede rekenregel.
{
  const {t}=boot();
  ok(["a","b","c","d","d2","e","f"].every(id=>Object.hasOwn(t.HULP,id)),"hulp a t/m f bestaan in één HULP-register");
  ok(t.HULP.e.mount==="hulp-e"&&t.HULP.f.mount==="hulp-f"&&ids.has("hulp-e-uitkomst")&&ids.has("hulp-f-uitkomst"),"mount-id's van E en F bestaan");
  ok(!t.HULP.e.poort&&!t.HULP.f.poort,"E en F hebben geen extra poortreden");
  ok(JSON.stringify(Object.keys(t.HULP_CALC).sort())==='["kostenOnvolledig","lmpCode","lmpStatus","microToegang","socialeModus"]',"HULP_CALC bevat alleen de whitelisthaken");
  for(const id of ["e","f"]){
    const h=t.HULP[id];
    const voorw=JSON.stringify([h.vragen.map(q=>q.toon||null),h.regels.map(r=>r.als)]);
    ok(!/:\s*-?\d/.test(voorw),"hulp "+id+": geen getal in een voorwaarde");
    const teksten=[h.titel,h.intro,...(h.buitenRekenmotor||[]),...(h.uitleg||[]).map(x=>x.tekst)];
    h.vragen.forEach(q=>teksten.push(q.tekst,q.waarom,q.controle,q.bron||""));
    Object.values(h.uitkomsten).forEach(u=>teksten.push(u.kop,u.tekst));
    teksten.forEach(x=>{
      ok(!/23\.?000/.test(x)&&!/%|procent/i.test(x),"hulp "+id+": geen vast getal of percentage in tekst: "+x.slice(0,50));
      ok(!/ONVERIFIEERD/.test(x),"hulp "+id+": geen intern label ONVERIFIEERD in gebruikerstekst");
      ok(!/—|–/.test(x),"hulp "+id+": geen lange streepjes");
    });
    ok(h.bron.every(b=>/^\d{4}-\d{2}-\d{2}$/.test(b.d)),"hulp "+id+": elke bron heeft een datum");
  }
  ok(JSON.stringify(t.HULP.e).includes("{{g.SOCIAL.lmpThreshold}}"),"E leest de drempel uit Peil via een token");
  ok(JSON.stringify(t.HULP.e.uitkomsten.nvt).includes("nog te verifiëren"),"toepasselijkheid op chambres d'hôtes draagt het label nog te verifiëren");
  // Vragen ontbreken nergens: elke uitkomst van een regel bestaat.
  for(const id of ["e","f"]) t.HULP[id].regels.forEach(r=>ok(Object.hasOwn(t.HULP[id].uitkomsten,r.uitkomst),"hulp "+id+": uitkomst "+r.uitkomst+" bestaat"));
}

// 2. lmpAfleiding is dezelfde rekenregel als de oude lmpCheck (pariteit over een raster) en geeft reden en ontbrekende gegevens.
{
  const oud=(t,x,p,state)=>{
    if(!t.gate.ok)return null;
    if(!["meuble_non","meuble_classe"].includes(state.context.activiteit)||x.householdScope!=="yes"||x.startjaar==="start")return null;
    if(t.omzet<=p.lmpThreshold)return "lmnp";
    if(x.otherIncome===null||!Number.isFinite(x.otherIncome)||x.otherIncome<0)return null;
    return t.omzet>x.otherIncome?"lmp":"lmnp";
  };
  let teller=0;
  for(const soort of ["meuble","cdh","own_home"])for(const scope of ["yes","no"])for(const sj of ["nee","start","na"])for(const omz of [10000,23000,23001,60000])for(const oi of [null,0,5000,60000,-5,NaN])for(const volledigProfiel of [true,false]){
    const {t}=boot();
    if(volledigProfiel)volledig(t,{soort,klas:"geen"});
    omzetZet(t,omz);Object.assign(t.state.tax,{householdScope:scope,startjaar:sj,otherIncome:oi});
    const tc=t.taxCompute();
    ok(t.lmpCheck(tc)===oud(tc,t.state.tax,t.GK.SOCIAL,t.state),"lmpCheck blijft gelijk aan de oude rekenregel: "+[soort,scope,sj,omz,oi,volledigProfiel]);
    const a=t.lmpAfleiding(tc);
    ok(a.status===t.lmpCheck(tc)&&Array.isArray(a.ontbreekt)&&typeof a.reden==="string","afleiding geeft status, reden en ontbrekende lijst");
    ok(a.status!==null||a.code==="activiteit"||a.ontbreekt.length>0,"zonder status staat er altijd wat ontbreekt (of de toets is niet van toepassing)");
    teller++;
  }
  ok(teller===3*2*3*4*6*2,"alle rasterpunten gedraaid");
  const {t}=boot();volledig(t,{klas:"geen"});omzetZet(t,30000);t.state.tax.otherIncome=null;
  let a=t.lmpAfleiding();ok(a.code==="inkomen"&&a.ontbreekt.some(x=>x.includes("overige beroepsinkomsten")),"boven de drempel zonder overige inkomsten: ontbreekt noemt de beroepsinkomsten");
  t.state.tax.otherIncome=10000;a=t.lmpAfleiding();ok(a.status==="lmp"&&a.omzet===30000&&a.drempel===23000&&a.overig===10000,"LMP met drempel 23.000 uit Peil en beroepsinkomsten 10.000");
  t.state.tax.otherIncome=30000;ok(t.lmpCheck()==="lmnp","ontvangsten gelijk aan de overige inkomsten: LMNP (niet hoger)");
}

// 3. Keuzehulp E: beslisregels, Weet ik niet, nooit zonder klik, Niet vastgesteld bij onvoldoende gegevens. Sinds pakket 3 is het fiscale huishouden het veld in stap 1 (geen eigen vraag in de hulp).
{
  const {t}=boot();
  volledig(t,{klas:"geen"});omzetZet(t,30000);t.state.tax.otherIncome=10000;t.state.tax.status="lmnp";t.state.tax.householdScope="yes";t.renderAll();
  let u=antwoord(t,"e",{q1:"ingevuld"});
  ok(u.key==="lmp"&&dg(u)==="tax.status=lmp"&&u.status==="aanname"&&u.onzeker===true,"boven drempel en boven overige inkomsten: LMP als voorlopige inschatting");
  ok(t.state.tax.status==="lmnp"&&t.state.tax.householdScope==="yes","antwoorden vullen niets in zonder klik");
  has(strip(t.hulpUitkomstHtml("e")),"Gebruik dit: ","gekozen status wijkt af: knop met de waarde van de uitkomst");
  has(strip(t.hulpUitkomstHtml("e")),"€ 23.000","drempel uit Peil in de tekst");
  t.hulpKies("e");
  ok(t.state.tax.status==="lmp"&&t.state.tax.householdScope==="yes"&&t.state.hulp.status["tax.status"]==="aanname","Gebruik dit zet de status met label Aanname, het huishouden blijft onaangeroerd");
  t.state.tax.otherIncome=50000;
  u=antwoord(t,"e",{q1:"ingevuld"});ok(u.key==="lmnp"&&dg(u)==="tax.status=lmnp","ontvangsten onder de overige inkomsten: LMNP");
  omzetZet(t,20000);u=antwoord(t,"e",{});ok(u.key==="lmnp","onder de drempel: LMNP direct, vraag over inkomsten verborgen");
  ok(!t.hulpHtml("e").includes('name="hulp-e-q1"'),"de vraag over de overige inkomsten is verborgen onder de drempel");
  omzetZet(t,30000);t.state.tax.otherIncome=null;
  u=antwoord(t,"e",{});ok(u===null,"boven de drempel zonder antwoord op de vraag over de inkomsten: nog geen uitkomst");
  u=antwoord(t,"e",{q1:"ingevuld"});ok(u.key==="inkomen"&&u.status==="onbekend"&&dg(u)==="","beroepsinkomsten ontbreken: Niet vastgesteld, geen status voorgesteld");
  has(strip(t.hulpUitkomstHtml("e")),"Wat ontbreekt","widget toont wat ontbreekt");has(strip(t.hulpUitkomstHtml("e")),"Niet ingevuld","beroepsinkomsten staan als Niet ingevuld");
  u=antwoord(t,"e",{q1:"weet_niet"});ok(u.key==="onbekend"&&u.doorgifte.length===0,"Weet ik niet bij de inkomsten: geen voorstel");
  t.state.tax.householdScope="no";u=antwoord(t,"e",{});ok(u.key==="omvang"&&u.doorgifte.length===0,"huishouden Nee of nog onbekend (het veld in stap 1): niet vast te stellen");
  t.state.tax.householdScope="yes";
  // Niet van toepassing / niet vastgesteld per activiteit.
  const c=boot().t;volledig(c,{soort:"cdh"});omzetZet(c,30000);c.state.tax.otherIncome=10000;c.state.tax.householdScope="yes";
  u=antwoord(c,"e",{});ok(u.key==="nvt"&&u.status==="onbekend"&&u.doorgifte.length===0,"chambre d'hôtes: Niet vastgesteld of niet van toepassing, geen status");
  // Startjaar en onvolledig profiel.
  const s=boot().t;volledig(s,{klas:"geen"});s.state.context.start="2026-04";s.state.tax.startjaar="start";s.state.tax.otherIncome=10000;omzetZet(s,30000);s.state.tax.householdScope="yes";
  u=antwoord(s,"e",{});ok(u.key==="startjaar"&&u.status==="onbekend","startjaar: geen status");
  const g=boot().t;g.state.tax.householdScope="yes";u=g.hulpUitkomst("e");ok(u.key==="gate"&&u.status==="onbekend","onvolledig profiel: Niet vastgesteld, eerst profiel afronden");
  has(strip(g.hulpUitkomstHtml("e")),"Niet vastgesteld","widget noemt de reden van de poort");
  // Niet-resident en RCS.
  const nr=boot().t;volledig(nr,{res:"non",klas:"geen"});omzetZet(nr,30000);nr.state.tax.otherIncome=10000;nr.state.tax.householdScope="yes";antwoord(nr,"e",{q1:"ingevuld"});
  has(strip(nr.hulpUitkomstHtml("e")),"niet-resident","niet-resident: opmerking over inkomen uit de woonstaat");
  has(strip(nr.hulpHtml("e")),"RCS","uitleg over RCS-inschrijving");has(strip(nr.hulpHtml("e")),"geen voorwaarde","RCS is geen voorwaarde van de toets");
  // De toets in Stap 6 blijft gelijk: socialHtml gebruikt dezelfde afleiding.
  ok(nr.lmpCheck()==="lmp","de bestaande lmpCheck geeft dezelfde uitkomst als de hulp");
}

// 4. Kostenchecklist H: onbekend, niet van toepassing, werkelijk nul; één plek voor per eenheid versus totaal.
{
  const {t}=boot();
  volledig(t,{units:3});t.renderAll();
  const basis=JSON.stringify([t.taxCompute(),t.socialCompute()]);
  ok(t.sumOpexJaar()===1000&&t.opexBasisVan("opexEnergie")==="totaal","standaard is de basis totaal: 1.000, ongewijzigd gedrag");
  t.zetOpexBasis("opexEnergie","per_eenheid");
  ok(t.sumOpexJaar()===3000&&t.opexPost("opexEnergie")===3000,"per eenheid bij 3 eenheden: één keer vermenigvuldigd, 3.000");
  t.state.financials.opexVerz=500;t.zetOpexBasis("opexVerz","totaal");
  ok(t.sumOpexJaar()===3500,"gemengd: per eenheid en totaal naast elkaar zonder dubbeltelling (3.000 + 500)");
  t.zetOpexBasis("opexEnergie","totaal");t.state.financials.opexEnergie=3000;t.state.financials.opexVerz=0;
  ok(t.sumOpexJaar()===3000,"3.000 als totaal geeft hetzelfde totaal als 1.000 per eenheid");
  ok(t.sumOpex()===t.sumOpexJaar()*1,"sumOpex gebruikt dezelfde som (geen tweede vermenigvuldiging)");
  t.zetOpexBasis("opexEnergie","per_eenheid");t.state.financials.opexEnergie=1000;t.state.project.unitCount=1;
  ok(t.sumOpexJaar()===1000,"met één eenheid maakt de basis niets uit");
  t.state.project.unitCount=3;t.renderAll();
  has(strip(t.el("opexSummary").innerHTML),"Eén keer vermenigvuldigd met 3 eenheden","samenvatting noemt de vermenigvuldiging eenmalig");
  hasNot(JSON.stringify(basis),"per_eenheid","(basisgegevens bevatten geen basis)");
  // Ongeldige basis wordt genegeerd.
  t.zetOpexBasis("opexEnergie","dubbel");t.zetOpexBasis("__proto__","totaal");ok(t.opexBasisVan("opexEnergie")==="per_eenheid","ongeldige basis genegeerd");
}
{
  const {t}=boot();volledig(t,{zonderPostKeuze:true});t.renderAll();
  // V22 (waarheidsgetrouwe statussen): een post zonder eigen keuze wordt na bevestiging NIET meer stil Werkelijk nul. De test hierboven verwachtte dat oude gedrag; nu blijft de onvolledig-melding staan tot de gebruiker per post kiest.
  ok(t.opexOnbekend().length>0&&t.opexOnvolledigTekst()!=="","na bevestiging van Stap 4 blijven niet gekozen posten Dat weet ik nog niet: onvolledig-melding blijft (V22)");
  ok(t.opexStatusVan("opexEnergie")==="ingevuld"&&t.opexStatusVan("opexAdmin")==="onbekend","status volgt het bedrag; een lege post blijft onbekend, ook na bevestiging");
  // Alleen een eigen keuze maakt er Werkelijk nul van (op een eigen instantie, zodat de rest van dit blok ongewijzigd blijft).
  { const b=boot();volledig(b.t,{zonderPostKeuze:true});b.t.opexOnbekend().forEach(k=>b.t.zetOpexStatus(k,"nul"));b.t.state.financials.confirmed="yes";b.t.renderAll();
    ok(b.t.opexOnbekend().length===0&&b.t.opexOnvolledigTekst()==="","na een eigen keuze Werkelijk nul per post: geen onvolledig-melding");
    ok(b.t.opexStatusVan("opexAdmin")==="nul","expliciet gekozen nul is Werkelijk nul"); }
  t.zetOpexStatus("opexAdmin","onbekend");t.renderAll();
  ok(t.opexOnbekend().includes("opexAdmin")&&t.state.financials.confirmed==="no","Dat weet ik nog niet: onbekend, Stap 4 moet opnieuw bevestigd");
  t.state.financials.confirmed="yes";ok(t.opexOnbekend().includes("opexAdmin"),"na opnieuw bevestigen blijft de bewust onbekende post onbekend (V22: de andere lege posten ook, tot de gebruiker kiest)");
  has(t.opexOnvolledigTekst(),"Accountant/administratie","onvolledig-tekst noemt de post");has(t.opexOnvolledigTekst(),"ondergrens","en zegt dat het een ondergrens is");
  has(strip(t.el("opexSummary").innerHTML),"onvolledig","Stap 4 toont onvolledig");
  t.state.financials.confirmed="yes";t.renderAll();
  has(strip(t.el("taxResult").innerHTML),"Onvolledig","Stap 6 toont onvolledig bij een onbekende post");
  has(strip(sec(t.el("report").innerHTML,"reportFin")),"onvolledig","rapport toont onvolledig");
  // Onbekend telt als 0, maar is niet stil: bedragen gelijk aan nvt en nul.
  // V22: de overige lege posten krijgen hier een eigen keuze Werkelijk nul (voorheen deed de bevestiging dat stilzwijgend), zodat alleen opexAdmin onbekend is.
  t.opexOnbekend().filter(k=>k!=="opexAdmin").forEach(k=>t.zetOpexStatus(k,"nul"));t.state.financials.confirmed="yes";
  const som=()=>JSON.stringify([t.taxCompute().chosenBase,t.taxCompute().opex,t.sumOpexJaar()]);
  const metOnbekend=som();
  t.zetOpexStatus("opexAdmin","nvt");t.state.financials.confirmed="yes";t.renderAll();
  ok(som()===metOnbekend&&t.opexOnbekend().length===0,"Niet van toepassing: zelfde bedrag, geen onvolledig-melding");
  hasNot(strip(t.el("taxResult").innerHTML),"Onvolledig","geen onvolledig-melding bij Niet van toepassing");
  t.zetOpexStatus("opexAdmin","nul");t.state.financials.confirmed="yes";ok(som()===metOnbekend&&t.opexOnbekend().length===0,"Werkelijk nul: zelfde bedrag, geen melding");
  // Bedrag typen en wissen.
  t.applyInput("financials","opexAdmin",400);ok(t.opexStatusVan("opexAdmin")==="ingevuld"&&t.state.financials.opexStatus.opexAdmin==="ingevuld","een bedrag boven 0 is ingevuld");
  t.applyInput("financials","opexAdmin",0);ok(t.opexStatusVan("opexAdmin")==="onbekend","het bedrag weer wissen geeft Dat weet ik nog niet (we weten niet waarom)");
  t.state.financials.confirmed="no";ok(t.opexOnbekend().join()==="opexAdmin","bevestiging maakt voor de status niets uit: alleen de post zonder eigen keuze is onbekend (V22)");
  // Status kiezen zet het bedrag op 0.
  t.applyInput("financials","opexVerz",250);t.zetOpexStatus("opexVerz","nvt");ok(t.state.financials.opexVerz===0&&t.opexStatusVan("opexVerz")==="nvt","status Niet van toepassing zet het bedrag op 0");
  // Opslaan en laden.
  t.zetOpexStatus("opexAdmin","nvt");t.zetOpexBasis("opexCFE","per_eenheid");
  t.renderAll();
}
{
  const {t,store}=boot();volledig(t);t.zetOpexStatus("opexAdmin","nvt");t.zetOpexBasis("opexCFE","per_eenheid");t.renderAll();
  const {t:t2}=boot(store.gitekompas_v1);
  ok(t2.state.financials.opexStatus.opexAdmin==="nvt"&&t2.state.financials.opexBasis.opexCFE==="per_eenheid","status en basis worden opgeslagen en geladen");
  const {t:t3}=boot(JSON.stringify({schema:3,context:{},project:{},financials:{opexStatus:{opexAdmin:"nvt",bestaatniet:"nvt",opexCFE:"vreemd"},opexBasis:{opexCFE:"<img>"}},tax:{},marketing:{}}));
  ok(t3.state.financials.opexStatus.opexAdmin==="nvt"&&!Object.hasOwn(t3.state.financials.opexStatus,"bestaatniet")&&!Object.hasOwn(t3.state.financials.opexStatus,"opexCFE")&&!Object.hasOwn(t3.state.financials.opexBasis,"opexCFE"),"onbekende sleutels en ongeldige waarden worden bij het laden genegeerd");
}

// 5. Regimevergelijking: identieke aannames, dezelfde bedragen als taxCompute, neutrale tekst.
{
  const {t}=boot();volledig(t,{klas:"geclassificeerd"});t.state.financials.opexEnergie=9000;t.renderAll();
  const voor=JSON.stringify([t.state.tax,t.state.context,t.state.financials]);
  const v=t.regimeVergelijking();
  ok(JSON.stringify([t.state.tax,t.state.context,t.state.financials])===voor,"state na de vergelijking identiek (runAs herstelt)");
  const tm=t.runAs({tax:{regime:"micro"}},()=>t.taxCompute()), tr=t.runAs({tax:{regime:"reel"}},()=>t.taxCompute());
  near(v.mi.t.microBase,7300,"micro-grondslag 7.300 (14.600 x 50%)");near(v.re.t.realBase,tr.realBase,"réel-grondslag gelijk aan taxCompute");
  near(v.mi.t.chosenBase,tm.chosenBase,"micro gekozen basis gelijk aan taxCompute");
  const sm=t.runAs({tax:{regime:"micro"}},()=>t.socialCompute()), sr=t.runAs({tax:{regime:"reel"}},()=>t.socialCompute());
  ok(v.mi.soc.amount===sm.amount&&v.re.soc.amount===sr.amount,"sociale gevolgen per regime komen uit socialCompute");
  near(v.mi.soc.amount,7300*0.186,"sociaal micro 18,6% x 7.300 = 1.357,80");
  const h=t.regimeVergelijkingHtml(), tx=strip(h);
  has(h,'id="regimeVergelijking"',"blok aanwezig");has(tx,"Belastbare grondslag","rij grondslag");has(tx,"Forfaitair abattement 50%","aftrek micro met abattement uit Peil");has(tx,"Werkelijke kosten","aftrek réel");
  has(tx,"Administratie","rij administratie");has(tx,"Toegankelijkheid","rij toegankelijkheid");has(tx,"Bekende onzekerheden","rij onzekerheden");has(tx,"Sociale lasten","rij sociale lasten");
  t.REGIME_KANTTEKENINGEN.forEach(k=>has(tx,k.slice(0,40),"kanttekening aanwezig"));ok(t.REGIME_KANTTEKENINGEN.length===5,"vijf kanttekeningen");
  has(tx,"geen advies","vergelijking zegt geen advies");hasNot(tx.toLowerCase(),"lager is beter","geen oordeel lager is beter");
  ok(!t.adviseRegime(14600,9000).reason.toLowerCase().includes("lager is beter")&&/geen advies/.test(t.adviseRegime(14600,9000).reason),"adviseRegime: neutrale tekst met geen advies");
  ok(Array.isArray(t.adviseRegime(14600,9000).factoren)&&t.adviseRegime(14600,9000).factoren.length===5,"adviseRegime geeft de vijf factoren mee");
  ok(t.adviseRegime(14600,100).recommended==="micro"||t.adviseRegime(14600,100).recommended==="reel","recommended blijft bestaan (rekenregel bij Laat tool adviseren)");
  // Niet-resident: minimumheffing per regime.
  const nr=boot().t;volledig(nr,{res:"non"});nr.renderAll();
  has(strip(nr.regimeVergelijkingHtml()),"Minimumheffing niet-residenten","niet-resident: rij minimumheffing");
  near(nr.regimeVergelijking().mi.t.minTax.amount,1460,"minimumheffing micro: 20% x 7.300 = 1.460");
  hasNot(strip(t.regimeVergelijkingHtml()),"Minimumheffing","resident: geen rij minimumheffing");
  // Niet vastgesteld: geen bedragen.
  const g=boot().t;g.renderAll();has(strip(g.regimeVergelijkingHtml()),"Niet vastgesteld","onvolledig profiel: Niet vastgesteld in de vergelijking");
  hasNot(strip(g.regimeVergelijkingHtml()).replace(/Forfaitair abattement[^.]*\./,""),"€ 7","geen grondslagbedrag zonder poort");
  // Toegang: micro niet toegestaan.
  const mt=boot().t;volledig(mt);Object.assign(mt.state.tax,{omzetVorig:200000,omzetVorig2:200000});mt.renderAll();
  has(strip(mt.regimeVergelijkingHtml()),"Niet toegestaan","micro niet toegestaan: zichtbaar in de vergelijking");
  // Kosten onvolledig: réel-grondslag gemarkeerd.
  const ko=boot().t;volledig(ko);ko.zetOpexStatus("opexAdmin","onbekend");ko.state.financials.confirmed="yes";ko.renderAll();
  has(strip(ko.regimeVergelijkingHtml()),"(onvolledig)","onbekende kostenpost: réel-grondslag gemarkeerd onvolledig");
  // De hele pagina: tabel in Stap 6.
  has(ko.el("taxResult").innerHTML,'id="regimeVergelijking"',"de vergelijking staat in Stap 6");
}

// 6. Hulp F: kiest nooit op grondslag alleen.
{
  const {t}=boot();volledig(t,{klas:"geclassificeerd"});t.renderAll();
  let u=antwoord(t,"f",{q1:"ja"});ok(u.key==="vergelijk"&&u.doorgifte.length===0,"bereid tot boekhouding: geen voorstel, de vergelijking beslist niet");
  u=antwoord(t,"f",{q1:"nee"});ok(u.key==="micro_admin"&&dg(u)==="tax.regime=micro"&&u.status==="aanname","niet bereid tot boekhouding: praktische aanname micro, label Aanname");
  has(strip(t.hulpUitkomstHtml("f")),"geen fiscaal oordeel","tekst benoemt dat het geen fiscaal oordeel is");
  u=antwoord(t,"f",{q1:"weet_niet"});ok(u.key==="onbekend"&&u.doorgifte.length===0,"Weet ik niet: geen voorstel");
  ok(t.state.tax.regime==="micro","antwoorden wijzigen het regime niet zonder klik");
  t.zetOpexStatus("opexAdmin","onbekend");t.state.financials.confirmed="yes";
  u=antwoord(t,"f",{q1:"ja"});ok(u.key==="kosten_open"&&u.doorgifte.length===0&&u.status==="onbekend","onbekende kostenpost: onvolledig, geen voorstel");
  const mt=boot().t;volledig(mt);Object.assign(mt.state.tax,{omzetVorig:200000,omzetVorig2:200000});
  u=antwoord(mt,"f",{q1:"nee"});ok(u.key==="reel_verplicht"&&u.doorgifte.length===0,"micro niet toegestaan: réel, geen keuze");
  const ot=boot().t;volledig(ot);Object.assign(ot.state.tax,{omzetVorig:null,omzetVorig2:null});
  u=antwoord(ot,"f",{q1:"ja"});ok(u.key==="toegang_open"&&u.status==="onbekend","micro-toegang onzeker: Niet vastgesteld");
  // Elke uitkomst met een regimedoorgifte blijft een Aanname, nooit voorgesteld op grondslag.
  Object.values(t.HULP.f.uitkomsten).forEach(x=>ok(x.doorgifte.every(d=>d.pad==="tax.regime"&&d.waarde==="micro"),"F stelt alleen micro voor, en alleen om praktische reden"));
}

// 7. Regressie: bedragen van bevestigde profielen ongewijzigd (met de hand berekend).
{
  const {t}=boot();volledig(t);t.renderAll();
  const x=t.taxCompute();
  near(x.omzet,14600,"omzet 14.600");near(x.microBase,7300,"micro-basis 7.300");near(x.opex,1000+1460,"kosten 1.000 + kanaalkosten 1.460");
  near(t.socialCompute().amount,1357.8,"sociaal 1.357,80");ok(x.gate.ok&&t.opexOnbekend().length===0,"poort open, geen onvolledig-melding bij volledig bevestigd profiel");
  near(t.cashflowCompute().opex,1000,"cashflow-kosten 1.000");
  const r=boot().t;volledig(r,{res:"non"});near(r.taxCompute().minTax.amount,1460,"minimumheffing niet-resident 1.460");
}

console.log("GîteKompas V10: "+n+" controles geslaagd.");
}finally{globalThis.Date=RealDate;}
