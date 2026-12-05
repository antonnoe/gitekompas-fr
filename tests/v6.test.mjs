// Regressietests V6: startjaarsuggestie met geïnjecteerde klok (huidig jaar 2026 en 2027), compliance met bron en datum, dashboardlabels, Peil-stempel.
// Draaien: node tests/v6.test.mjs (geen netwerk, geen afhankelijkheden).
import fs from "node:fs";
const html=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
const config=fs.readFileSync(new URL("../peil-config.js",import.meta.url),"utf8");
const script=html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]));
const init='  load();\n  setTab("t1");\n  renderAll();';
if(!script.includes(init))throw Error("test hook missing");
const expose=script.replace(init,init+'\n  window.test={state,renderAll,startjaarConflict,startjaarHint,startjaarSuggestie,proratieDagen};');

const RealDate=Date;
// Klok vastzetten: new Date() zonder argumenten geeft 1 juni van het opgegeven jaar.
const zetJaar=y=>{globalThis.Date=class extends RealDate{constructor(...a){a.length?super(...a):super(RealDate.UTC(y,5,1))}static now(){return RealDate.UTC(y,5,1)}}};
function boot(){
  const win={};new Function("window",config)(win);
  const elements=new Map();
  const make=()=>({value:"",innerHTML:"",textContent:"",hidden:false,style:{},classList:{add(){},remove(){}},addEventListener(){},setAttribute(){},appendChild(){}});
  const doc={getElementById:id=>{if(!ids.has(id))throw Error("DOM id missing "+id);if(!elements.has(id))elements.set(id,make());return elements.get(id)},querySelectorAll:()=>[],createElement:()=>make()};
  const store={};
  const ls={getItem:k=>Object.hasOwn(store,k)?store[k]:null,setItem(k,v){store[k]=v},removeItem(k){delete store[k]}};
  new Function("window","document","localStorage",expose)(win,doc,ls);
  return {t:win.test,el:id=>elements.get(id)};
}
let n=0;const ok=(v,m)=>{n++;if(!v)throw Error("FOUT: "+m)};
const sec=(h,id)=>{const a=h.indexOf('id="'+id+'"'),b=h.indexOf('<!--/'+id+'-->');if(a<0||b<a)throw Error('sectie ontbreekt: '+id);return h.slice(a,b);};
const has=(s,x,m)=>ok(String(s).includes(x),m+" (mist: "+x+")");
const strip=s=>String(s).replace(/<[^>]*>/g,"").replace(/&amp;/g,"&").replace(/&#39;|&#x27;|&#039;/g,"'");

// 1. Startjaarsuggestie: één functie, hulpregel en waarschuwing gebruiken die; geen afhankelijkheid van MICRO_JAAR.
try{
  for(const cur of [2026,2027]){
    zetJaar(cur);
    const {t}=boot();
    const zet=(start,v)=>{t.state.context.start=start;t.state.tax.startjaar=v};
    const verwacht=[[`${cur+1}-03`,"start"],[`${cur}-07`,"start"],[`${cur-1}-03`,"na"],[`${cur-2}-12`,"nee"],[`${cur-5}-01`,"nee"]];
    for(const [st,sug] of verwacht){
      zet(st,sug);
      ok(t.startjaarSuggestie()===sug,`${cur}: startmaand ${st} geeft suggestie ${sug}`);
      ok(t.startjaarConflict()===null,`${cur}: ${st} met ${sug}: geen waarschuwing`);
      for(const ander of ["start","na","nee"].filter(x=>x!==sug)){
        zet(st,ander);
        ok(t.startjaarConflict()===t.startjaarHint()&&t.startjaarConflict()!=="",`${cur}: ${st} met ${ander}: waarschuwing is de hulpregel`);
      }
    }
    zet("","nee");ok(t.startjaarSuggestie()===null&&t.startjaarHint()===""&&t.startjaarConflict()===null,`${cur}: zonder startmaand niets`);
  }
  // De gevraagde scenario's.
  zetJaar(2026);
  {const {t,el}=boot();t.state.context.start="2027-07";t.state.tax.startjaar="nee";
    ok(/Ja, dit is het startjaar/.test(t.startjaarConflict()),"2026: start 2027-07 met 'nee' geeft nu wel een waarschuwing");
    t.renderAll();has(el("startjaarWarn").innerHTML,"waarschijnlijk: Ja, dit is het startjaar","waarschuwing zichtbaar in stap 2");
    ok(t.state.tax.startjaar==="nee","veld niet gewijzigd");}
  zetJaar(2027);
  {const {t}=boot();t.state.context.start="2026-07";t.state.tax.startjaar="na";
    ok(t.startjaarConflict()===null,"2027: start 2026-07 met 'na': geen tegenstrijdigheid");
    has(t.startjaarHint(),"waarschijnlijk: Nee, het jaar na het startjaar","2027: hulpregel zegt 'na'");
    t.state.tax.startjaar="start";
    has(t.startjaarConflict(),"waarschijnlijk: Nee, het jaar na het startjaar","2027: 'start' bij 2026-07 wijkt af");}
}finally{globalThis.Date=RealDate}

// 2. Compliance (GK-013): bron en datum.
{
  const comp=(act)=>{const {t,el}=boot();Object.assign(t.state.context,{activiteit:act,residentie:"fr"});t.renderAll();return strip(sec(el("report").innerHTML,"reportComp"))};
  const all=[comp("cdh"),comp("meuble_classe"),comp("own_home")];
  for(const x of all){
    for(const w of ["Taxe de séjour: per persoon per nacht","betaalintermediair","niet-professionele verhuurders","30 juni en 31 december","art. L2333-34 CGCT","Service-Public F31635, 1 januari 2026","aangifte en afdracht bij de gemeente","guichet unique (formalites.entreprises.gouv.fr; geraadpleegd 4 december 2026)","Controleer lokale regels bij de mairie","CFE: vrijstelling"])has(x,w,"algemeen: "+w);
  }
  const mt=all[1];
  for(const w of ["Bij changement d’usage (art. L631-10 CCH): DPE klasse A tot en met E, vanaf 1 januari 2034 klasse A tot en met D","Vanaf 1 januari 2034 geldt ook art. L324-2-2 Code du tourisme: de burgemeester kan een DPE opvragen; geldt niet als het meublé je hoofdverblijf is","geraadpleegd 4 december 2026","Service-Public meldde op 27 juli 2026 dat de landelijke aanvraagdienst voor het vierde kwartaal 2026 was voorzien; controleer de actuele stand"])has(mt,w,"meublé: "+w);
  ok((mt.match(/Légifrance, geraadpleegd 4 december 2026/g)||[]).length>=2,"beide DPE-bronnen hebben de datum");
  ok(!/aanvraagdienst is nog niet open/.test(mt),"oude zin 'nog niet open' is weg");
  has(all[2],"Registratie meublé de tourisme geldt ook bij verhuur van je eigen woning (art. L324-1-1 Code du tourisme, in vigueur sinds 20 mei 2026","eigen woning: registratie");
}

// 3. Dashboardlabels in het startjaar.
{
  const {t,el}=boot();
  Object.assign(t.state.context,{residentie:"fr",sociaal:"fr",activiteit:"meuble_classe",start:`${new Date().getFullYear()}-07`,adres:"t",confirmedAddress:"t",commune:"t",insee:"12345"});
  t.state.tax.startjaar="start";t.renderAll();
  has(el("dashMetrics").innerHTML,"Brutojaaromzet (startjaar, naar rato)","label omzet in startjaar");
  has(el("dashMetrics").innerHTML,"Jaarlijkse bedrijfskosten incl. kanalen (startjaar, naar rato)","label kosten in startjaar");
  t.state.tax.startjaar="nee";t.renderAll();
  ok(!el("dashMetrics").innerHTML.includes("startjaar, naar rato"),"geen toevoeging buiten het startjaar");
}

console.log(`GîteKompas V6: ${n} controles geslaagd.`);
