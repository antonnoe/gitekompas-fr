// Regressietests V13: btw-grenzen uit één bron (HULP_DREMPELS), uitleg prélèvements sociaux, integratie in iframe (statische controles).
// Draaien: node tests/v13.test.mjs (geen netwerk, geen afhankelijkheden).
import fs from "node:fs";
const html=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
const config=fs.readFileSync(new URL("../peil-config.js",import.meta.url),"utf8");
const script=html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]));
const init='  load();\n  setTab("t1");\n  renderAll();';
if(!script.includes(init))throw Error("test hook missing");
const expose=script.replace(init,init+'\n  window.test={PS_UITLEG,psUitlegHtml,hulpHtml,HULP,HULP_DREMPELS,BTW_REGEL,BTW_SIGNAAL_OMZET,BTW_OPVALLEND_TEKST,hulpTekst,vulTokens};');
function boot(){
  const win={};new Function("window",config)(win);
  const make=()=>({value:"",innerHTML:"",textContent:"",hidden:false,style:{},classList:{add(){},remove(){}},addEventListener(){},setAttribute(){},appendChild(){}});
  const elements=new Map();
  const doc={getElementById:id=>{if(!ids.has(id))throw Error("DOM id missing "+id);if(!elements.has(id))elements.set(id,make());return elements.get(id)},querySelectorAll:()=>[],createElement:()=>make()};
  const ls={getItem:()=>null,setItem(){},removeItem(){}};
  new Function("window","document","localStorage",expose)(win,doc,ls);
  return win.test;
}
let n=0;const ok=(v,m)=>{n++;if(!v)throw Error("FOUT: "+m)};
const t=boot();

// 1. De teksten zijn identiek aan de oorspronkelijke tekst (zonder tokens).
ok(t.BTW_REGEL==="Btw: para-hôtellerie (minstens 3 van de 4 diensten: ontbijt, dagelijkse schoonmaak, linnen, receptie) is btw-plichtig, tegen 10%. Franchise: logies 85.000 euro (93.500), diensten 37.500 euro (41.250), ongewijzigd in 2026. Btw is niet gemodelleerd. Bronnen: BOI-TVA-CHAMP-10-10-50-20 en Service-Public F21746.","BTW_REGEL ongewijzigd gerenderd");
ok(t.BTW_OPVALLEND_TEKST==="Let op, btw: bij hotelachtige diensten (ZFRR, of bij chambres d'hôtes ontbijt en linnen) of een omzet vanaf € 80.000 zit je dicht bij of boven de btw-franchise voor logies. De tool rekent de btw niet uit; laat de btw-plicht en het tarief door een comptable vaststellen.","BTW_OPVALLEND_TEKST ongewijzigd gerenderd");
ok(t.BTW_SIGNAAL_OMZET===80000,"signaalgrens 80000");
ok(!/\{\{/.test(t.BTW_REGEL+t.BTW_OPVALLEND_TEKST),"geen onvervulde tokens");
for(const k of ["btwFranchiseLogies","btwFranchiseLogiesLopend","btwFranchiseDiensten","btwFranchiseDienstenLopend","btwSignaalOmzet","btwTarief"]){
  const d=t.HULP_DREMPELS[k];ok(d&&Number.isFinite(d.waarde)&&d.bron&&/^\d{4}-\d{2}-\d{2}$/.test(d.datum),k+" heeft waarde, bron en datum");
}

// 2. Elk getal staat precies één keer in index.html (in HULP_DREMPELS), nergens in teksten of signalen.
for(const [re,naam] of [[/(?<![\d.#])(?:85\.000|85000)(?![\d])/g,"85.000"],[/(?<![\d.#])(?:93\.500|93500)(?![\d])/g,"93.500"],[/(?<![\d.#])(?:37\.500|37500)(?![\d])/g,"37.500"],[/(?<![\d.#])(?:41\.250|41250)(?![\d])/g,"41.250"],[/(?<![\d.#])(?:80\.000|80000)(?![\d])/g,"80.000"]]){
  const c=(html.match(re)||[]).length;ok(c===1,naam+" komt "+c+" keer voor in index.html (verwacht 1)");
}
ok(!/\b10 ?%|\b10 procent/.test(html.replace(/\{\{d\.btwTarief\}\}/g,"")),"het btw-tarief staat niet als vast getal in teksten");
ok((html.match(/btwTarief:\{waarde:10,/g)||[]).length===1,"btwTarief eenmalig gedefinieerd");

// 3. Prélèvements sociaux: één uitleg in Stap 6 en keuzehulp D, 2 tot 5 zinnen, zonder getallen, met label nog te verifiëren.
const ps=t.PS_UITLEG;
ok(ps.kop==="Wat zijn prélèvements sociaux?","kop van de uitleg");
ok(!/\d/.test(ps.tekst.replace(/\b[SA]1\b/g,""))&&!/%|€/.test(ps.tekst),"geen percentage of bedrag in de uitleg");
ok(/CSG/.test(ps.tekst)&&/CRDS/.test(ps.tekst)&&/S1/.test(ps.tekst)&&/A1/.test(ps.tekst)&&/[Mm]icro-social/.test(ps.tekst),"CSG, CRDS, S1/A1 en micro-social genoemd");
ok(/nog te verifiëren/.test(ps.tekst)&&!/vérifié|gelezen op/.test(ps.tekst),"bron met label nog te verifiëren");
ok(t.HULP.d.uitleg[0]===ps,"keuzehulp D gebruikt dezelfde uitleg");
ok(/<details class="help"><summary>Wat zijn prélèvements sociaux\?<\/summary>/.test(t.psUitlegHtml()),"inklapbare details in Stap 6");
ok((html.match(/id="ps-uitleg"/g)||[]).length===1,"één mount in Stap 6");
console.log("GîteKompas V13: "+n+" controles geslaagd.");
