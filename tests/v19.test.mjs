// Regressietests V19 (ingebed op Infofrankrijk): detectie van de ingebedde modus, berichten naar de ouderpagina (alleen bron, type en hoogte),
// niets versturen buiten een iframe, debounce van de hoogte, het bericht "boven" na een stapwissel, de link naar de volledige pagina.
// Draaien: node tests/v19.test.mjs (geen netwerk, geen afhankelijkheden).
import fs from "node:fs";
const html=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
const config=fs.readFileSync(new URL("../peil-config.js",import.meta.url),"utf8");
const script=html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]));
const init='  load();\n  setTab("t1");\n  renderAll();';
if(!script.includes(init))throw Error("test hook missing");
const expose=script.replace(init,init+'\n  window.test={INGEBED,state,toonStap,planHoogte,sluitNav};\n');
let n=0;const ok=(v,m)=>{n++;if(!v)throw Error("FOUT: "+m)};

// modus: "top" (geen iframe), "iframe" (self!==top), "fout" (vergelijken gooit), "geenwindow"
function boot(modus,opt){
  opt=opt||{};
  const win={};new Function("window",config)(win);
  const posted=[],rafs=[],observers=[],classes=new Set(),listeners={};
  win.addEventListener=(t,f)=>{(listeners[t]=listeners[t]||[]).push(f)};
  win.requestAnimationFrame=f=>{rafs.push(f);return rafs.length};
  win.ResizeObserver=class{constructor(f){this.f=f;observers.push(this)}observe(el){this.el=el}};
  win.scrollTo=()=>{};
  const parent={postMessage:(m,o)=>posted.push({m,o})};
  win.parent=parent;
  if(modus==="top"){win.self=win;win.top=win}
  else if(modus==="iframe"){win.self=win;win.top={}}
  else if(modus==="fout"){win.self=win;Object.defineProperty(win,"top",{get(){throw new Error("SecurityError")}})}
  const body={offsetHeight:opt.hoogte||1000};
  const root={scrollHeight:5000,classList:{add:c=>classes.add(c),remove:c=>classes.delete(c)}};
  const elements=new Map();
  const make=()=>({value:"",innerHTML:"",textContent:"",hidden:false,style:{},classList:{add(){},remove(){},contains(){return false}},addEventListener(){},setAttribute(){},appendChild(){},focus(){}});
  const docListeners={};
  const doc={documentElement:root,body,getElementById:id=>{if(!ids.has(id))throw Error("DOM id missing "+id);if(!elements.has(id))elements.set(id,make());return elements.get(id)},querySelectorAll:()=>[],createElement:()=>make(),addEventListener:(t,f,c)=>{(docListeners[t]=docListeners[t]||[]).push(f)}};
  const store={};
  const ls={getItem:k=>Object.hasOwn(store,k)?store[k]:null,setItem(k,v){store[k]=v},removeItem(k){delete store[k]}};
  if(modus==="geenwindow"){ const kaal={};new Function("window",config)(kaal);new Function("window","document","localStorage",expose)(kaal,doc,ls); return {t:kaal.test,posted,rafs,observers,classes,body}; }
  new Function("window","document","localStorage",expose)(win,doc,ls);
  return {t:win.test,posted,rafs,observers,classes,body,docListeners};
}
const draai=b=>{while(b.rafs.length){const f=b.rafs.shift();f()}};
const alleenToegestaan=p=>{
  const k=Object.keys(p.m).sort().join(",");
  return p.m.bron==="gitekompas"&&((p.m.type==="hoogte"&&k==="bron,hoogte,type"&&Number.isInteger(p.m.hoogte))||(p.m.type==="boven"&&k==="bron,type"));
};

// 1. Detectie
{
  const top=boot("top");
  ok(top.t.INGEBED===false,"buiten een iframe: niet ingebed");
  ok(!top.classes.has("is-ingebed"),"buiten een iframe: geen klasse is-ingebed");
  const fr=boot("iframe");
  ok(fr.t.INGEBED===true,"in een iframe: ingebed");
  ok(fr.classes.has("is-ingebed"),"in een iframe: klasse is-ingebed op html");
  const fout=boot("fout");
  ok(fout.t.INGEBED===true&&fout.classes.has("is-ingebed"),"een fout bij het vergelijken geldt als ingebed");
  const gw=boot("geenwindow");
  ok(gw.t.INGEBED===false,"zonder window (Node): niet ingebed");
}
// 2. Buiten een iframe wordt niets verstuurd, ook niet na stapwissels
{
  const b=boot("top");
  b.t.toonStap(3);b.t.toonStap(7);b.t.planHoogte();draai(b);
  ok(b.posted.length===0,"buiten een iframe: geen enkel bericht");
  ok(b.observers.length===0,"buiten een iframe: geen ResizeObserver");
}
// 3. In een iframe: hoogte bij laden, alleen bron/type/hoogte, geheel getal, origin *
{
  const b=boot("iframe",{hoogte:1234.4});
  ok(b.observers.length===1&&b.observers[0].el.classList!==undefined,"ResizeObserver op document.documentElement");
  draai(b);
  ok(b.posted.length===1,"bij laden precies één hoogtebericht");
  ok(b.posted[0].m.hoogte===1235&&b.posted[0].m.type==="hoogte","hoogte is de inhoudshoogte (body), afgerond naar boven, niet scrollHeight van het document");
  ok(b.posted[0].o==="*","targetOrigin is *");
  ok(b.posted.every(alleenToegestaan),"berichten bevatten alleen bron, type en hoogte");
  // 4. Debounce: veel aanvragen in één frame geven één meting; kleine wijziging (<=2 px) wordt niet verstuurd
  b.posted.length=0;
  for(let i=0;i<10;i++)b.t.planHoogte();
  ok(b.rafs.length===1,"debounce: tien aanvragen, één requestAnimationFrame");
  draai(b);
  ok(b.posted.length===0,"geen bericht als de hoogte niet veranderd is");
  b.body.offsetHeight=1236;b.t.planHoogte();draai(b);
  ok(b.posted.length===0,"verandering van 1 px wordt niet verstuurd");
  b.body.offsetHeight=1237;b.t.planHoogte();draai(b);
  ok(b.posted.length===0,"verandering van precies 2 px wordt niet verstuurd (alleen groter dan 2)");
  b.body.offsetHeight=1239;b.t.planHoogte();draai(b);
  ok(b.posted.length===1&&b.posted[0].m.hoogte===1239,"verandering van meer dan 2 px wordt wel verstuurd");
  // ResizeObserver roept dezelfde route aan
  b.posted.length=0;b.body.offsetHeight=800;b.observers[0].f();draai(b);
  ok(b.posted.length===1&&b.posted[0].m.hoogte===800,"ResizeObserver geeft een kleinere hoogte door (geen plakkende hoogte)");
}
// 5. Stapwissel: boven + hoogte; begin (stil) geeft geen boven
{
  const b=boot("iframe");draai(b);b.posted.length=0;
  b.body.offsetHeight=2500;
  b.t.toonStap(4);
  ok(b.posted.some(p=>p.m.type==="boven"),"na een stapwissel gaat het bericht boven uit");
  draai(b);
  ok(b.posted.some(p=>p.m.type==="hoogte"&&p.m.hoogte===2500),"na een stapwissel gaat de nieuwe hoogte uit");
  ok(b.posted.every(alleenToegestaan),"alle berichten na de stapwissel hebben alleen toegestane velden");
  const aantalBoven=b.posted.filter(p=>p.m.type==="boven").length;
  b.t.toonStap(4,{stil:true});
  ok(b.posted.filter(p=>p.m.type==="boven").length===aantalBoven,"stil tonen (starten) geeft geen boven");
  const naBoven=b.posted.length;b.t.sluitNav();
  ok(b.rafs.length===1,"paneel sluiten plant een hoogtemeting");draai(b);
}
// 6. Een erdoor gevulde invoer lekt nooit in een bericht
{
  const b=boot("iframe");
  b.t.state.context.adres="Rue Geheim 1";b.t.state.tax.omzetVorig=12345;
  draai(b);b.t.toonStap(6);draai(b);
  ok(!JSON.stringify(b.posted).includes("Geheim")&&!JSON.stringify(b.posted).includes("12345"),"geen gebruikersinvoer in berichten");
}
// 7. Opmaak: link naar volledige pagina alleen in ingebedde modus, veilig en met één korte zin; geen fixed in ingebedde modus op mobiel
{
  const m=html.match(/<div class="[^"]*alleen-ingebed[^"]*">[\s\S]*?<\/div>/);
  ok(m,"blok met link naar volledige pagina bestaat");
  ok(/href="https:\/\/gitekompas-fr\.vercel\.app\/#stap-7"/.test(m[0])&&/target="_blank"/.test(m[0])&&/rel="noopener"/.test(m[0]),"link naar #stap-7 met target=_blank en rel=noopener");
  ok(/Open op volledige pagina/.test(m[0]),"linktekst");
  ok(/\.alleen-ingebed a\{[^}]*color:var\(--maroon\)/.test(html)&&/\.alleen-ingebed a\{[^}]*min-height:44px/.test(html)&&/\.alleen-ingebed a:focus-visible\{outline:3px/.test(html),"link opgemaakt als secundaire knop met focus");
  ok(/<link rel="icon" href="data:/.test(html),"inline favicon, geen /favicon.ico-404");
  ok(/\.alleen-ingebed\{display:none\}/.test(html)&&/\.is-ingebed \.alleen-ingebed\{display:block\}/.test(html),"alleen zichtbaar in ingebedde modus");
  ok(/no-print/.test(m[0]),"niet in print");
  ok(/\.is-ingebed #nav\{position:static/.test(html)&&/\.is-ingebed \.bar\{position:static\}/.test(html),"mobiel ingebed: balk en paneel in de stroom");
  ok(!/\d\s*d?vh\b/.test(html),"geen vh-eenheden");
}
console.log("GîteKompas V19: "+n+" controles geslaagd.");
