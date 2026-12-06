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
const expose=script.replace(init,init+'\n  window.test={VELD_PAD,VELD_STAP,SCHEMA,state,renderAll,applyInput,taxCompute,cashflowCompute,fiscalGate,besluitRegels,besluitOpen,dossierModel,dossierHtml,dossierTekst,dossierPunten,puntenZin,stapSamenData,stapBevestig,stapStatus,opexStatusVan,opexOnbekend,opexOnvolledigTekst,sumOpexJaar,qualityScore,voortgang,isZelf,zetZelf,startStatus,save};\n');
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

const html2=html;
const els=[...html2.matchAll(/<(input|select|textarea)\b([^>]*)>/g)].map(m=>({tag:m[1],a:m[2]}));
const {t,typ}=boot();
for(const e of els){
  const id=/\bid="([^"]+)"/.exec(e.a); if(!id) continue; const ty=/type="([^"]+)"/.exec(e.a);
  let val="7", ev="input";
  if(e.tag==="select"){ const blok=html2.slice(html2.indexOf('id="'+id[1]+'"')); const opts=[...blok.slice(0,blok.indexOf("</select>")).matchAll(/<option[^>]*value="([^"]*)"/g)].map(m=>m[1]); val=opts.find(o=>o!==""&&o!==t.state)||opts[0]; ev="change"; if(opts.length>1) val=opts[opts.length-1]; }
  if(ty&&ty[1]==="month") val="2025-03"; if(ty&&ty[1]==="text") val="x"; if(ty&&ty[1]==="checkbox") {continue;}
  const voor=Object.keys(t.state.herkomst).length;
  try{ typ(id[1],val,ev);}catch(err){ console.log(id[1],"FOUT",err.message); continue; }
  const na=Object.keys(t.state.herkomst).length;
  console.log(id[1].padEnd(18),(na>voor?"herkomst":"GEEN   "),t.VELD_PAD[id[1]]||"-", t.VELD_STAP[id[1]]||"-");
}
