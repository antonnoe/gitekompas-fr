// Regressietests V4: btw (GK-002), barème en beperkingen (GK-005), woonstaat (GK-006), labels (GK-010, -012), ZFRR-melding (GK-011),
// compliance (GK-013), ARIA (GK-015), plaatsaanduiding (GK-017), privacy (GK-014).
// Draaien: node tests/v4.test.mjs (geen netwerk, geen afhankelijkheden). Verwachtingen zijn met de hand opgesteld uit het auditrapport.
import fs from "node:fs";
const html=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
const config=fs.readFileSync(new URL("../peil-config.js",import.meta.url),"utf8");
const script=html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]));
const init='  load();\n  setTab("t1");\n  renderAll();';
if(!script.includes(init))throw Error("test hook missing");
const expose=script.replace(init,init+'\n  window.test={state,renderAll,taxCompute};');

function boot(stored){
  const win={};new Function("window",config)(win);
  const elements=new Map();
  const make=()=>({value:"",innerHTML:"",textContent:"",hidden:false,style:{},classList:{add(){},remove(){}},addEventListener(){},setAttribute(){},appendChild(){}});
  const doc={getElementById:id=>{if(!ids.has(id))throw Error("DOM id missing "+id);if(!elements.has(id))elements.set(id,make());return elements.get(id)},querySelectorAll:()=>[],createElement:()=>make()};
  const store={...stored};
  const ls={getItem:k=>Object.hasOwn(store,k)?store[k]:null,setItem(k,v){store[k]=v},removeItem(k){delete store[k]}};
  new Function("window","document","localStorage",expose)(win,doc,ls);
  return {t:win.test,el:id=>elements.get(id),store};
}
let n=0;const ok=(v,m)=>{n++;if(!v)throw Error("FOUT: "+m)};
const sec=(h,id)=>{const a=h.indexOf('id="'+id+'"'),b=h.indexOf('<!--/'+id+'-->');if(a<0||b<a)throw Error('sectie ontbreekt: '+id);return h.slice(a,b);};
const has=(s,x,m)=>ok(String(s).includes(x),m+" (mist: "+x+")");
const hasNot=(s,x,m)=>ok(!String(s).includes(x),m+" (staat er ten onrechte in: "+x+")");

// 1. Btw-keuze: standaard excl., waarschuwing bij incl., opslag en validatie.
{
  const {t,el,store}=boot({});
  ok(t.state.tax.btwBasis==="excl","standaard excl. btw");
  has(html,'<select id="btwBasis"><option value="excl">excl. btw (standaard)</option><option value="incl">incl. btw</option><option value="onbekend">Dat weet ik nog niet</option></select>',"keuzeveld excl/incl/onbekend in Stap 5 (pakket 3: Dat weet ik nog niet is een keuze in het veld zelf)");
  has(html,'<label for="btwBasis">Prijzen en omzet zijn <span id="statusBtwBasis"></span></label>',"label bij de keuze");
  ok(el("btwWarn").innerHTML==="","geen btw-waarschuwing bij excl. en kleine omzet");
  t.state.tax.btwBasis="incl";t.renderAll();
  has(el("btwWarn").innerHTML,"De tool rekent de btw niet uit","waarschuwing bij incl. btw in Stap 5");
  has(el("btwWarn").innerHTML,"micro-BIC en réel rekenen met omzet excl. btw","waarschuwing noemt micro-BIC en réel");
  has(el("btwBox").innerHTML,"De tool rekent de btw niet uit","waarschuwing ook in Stap 6");
  ok(JSON.parse(store.gitekompas_v1).tax.btwBasis==="incl","keuze wordt opgeslagen");
  const again=boot({gitekompas_v1:store.gitekompas_v1});
  ok(again.t.state.tax.btwBasis==="incl","keuze komt terug na laden");
  const bad=boot({gitekompas_v1:JSON.stringify({context:{},project:{},financials:{},marketing:{},tax:{btwBasis:'<img src=x onerror=1>'}})});
  ok(bad.t.state.tax.btwBasis==="excl","ongeldige waarde valt terug op excl.");
  const bad2=boot({gitekompas_v1:JSON.stringify({context:{},project:{},financials:{},marketing:{},tax:{btwBasis:1}})});
  ok(bad2.t.state.tax.btwBasis==="excl","getal als waarde valt terug op excl.");
}

// 2. Vaste btw-regel in Stap 6 en rapport; extra waarschuwing bij zfrrDiensten of omzet vanaf 80.000.
{
  const {t,el}=boot({});
  for(const id of ["btwBox","reportTax"]){
    const x=id==="reportTax"?sec(el("report").innerHTML,"reportTax"):el(id).innerHTML;
    for(const w of ["para-hôtellerie","minstens 3 van de 4 diensten","ontbijt, dagelijkse schoonmaak, linnen, receptie","10%","85.000","93.500","37.500","41.250","ongewijzigd in 2026","Btw is niet gemodelleerd","BOI-TVA-CHAMP-10-10-50-20","Service-Public F21746"])has(x,w,"btw-regel in "+id);
  }
  ok(!el("btwBox").innerHTML.includes("alert danger"),"geen opvallende waarschuwing bij standaardinvoer");
  Object.assign(t.state.tax,{omzetBron:"manual",omzet:79999,kanaalKosten:0});t.renderAll();
  ok(!el("btwBox").innerHTML.includes("alert danger"),"79.999: geen opvallende waarschuwing");
  t.state.tax.omzet=80000;t.renderAll();
  has(el("btwBox").innerHTML,"alert danger","80.000: opvallende waarschuwing in Stap 6");
  has(el("btwWarn").innerHTML,"alert danger","80.000: opvallende waarschuwing in Stap 5");
  has(sec(el("report").innerHTML,"reportTax"),"alert danger","80.000: opvallende waarschuwing in rapport");
  t.state.tax.omzet=20000;t.renderAll();
  ok(!el("btwBox").innerHTML.includes("alert danger"),"terug naar 20.000: waarschuwing weg");
  t.state.tax.zfrrDiensten="yes";t.renderAll();
  has(el("btwBox").innerHTML,"alert danger","zfrrDiensten=yes: opvallende waarschuwing");
}

// 3. Minimumheffing: barèmejaar, voorlopigheid, beperkingen (GK-005) en woonstaatregel (GK-006).
{
  const {t,el}=boot({});
  Object.assign(t.state.context,{residentie:"non",sociaal:"eea",activiteit:"meuble_classe",start:"2024-12"});
  Object.assign(t.state.tax,{omzetBron:"manual",omzet:14600,worldIncome:90000});t.renderAll();
  for(const id of ["taxResult","reportTax"]){
    const x=id==="reportTax"?sec(el("report").innerHTML,"reportTax"):el(id).innerHTML;
    has(x,"Barème inkomsten 2025; voor inkomsten 2026 nog niet vastgesteld op 4 december 2026","barèmejaar in "+id);
    for(const w of ["één part","alleen deze activiteit","geen andere Franse inkomsten","niet voor Schumacker-niet-residenten","taux moyen is een optie die je zelf aanvinkt en moet kunnen onderbouwen"])has(x,w,"beperking in "+id);
    for(const w of ["Je aangifte in je woonstaat is apart nodig en niet gemodelleerd","de Franse inkomsten tellen daar mee voor het tarief","verdrag Nederland-Frankrijk art. 6 en 24 A","verdrag België-Frankrijk art. 3 en 19 A"])has(x,w,"woonstaatregel in "+id);
  }
  t.state.context.residentie="fr";t.renderAll();
  hasNot(el("taxResult").innerHTML,"woonstaat is apart nodig","resident krijgt de woonstaatregel niet");
  hasNot(sec(el("report").innerHTML,"reportTax"),"woonstaat is apart nodig","resident: niet in rapport");
}

// 4. ZFRR-melding (GK-011).
{
  const {t,el}=boot({});
  hasNot(el("zfrrNote").innerHTML,"2023/2831","zonder ZFRR-keuze geen de-minimistekst");
  t.state.tax.zfrrOk="yes";t.renderAll();
  for(const w of ["bij gewone FRR","réel-regime dat bij de oprichting is gekozen","BOI-BIC-CHAMP-80-10-75-10 § 80","de-minimisregel","2023/2831","BOI-BIC-CHAMP-80-10-75-40 § 230","toetst de gemeente niet","arrêté van 19 juni 2024","gewijzigd op 14 april 2025"])has(el("zfrrNote").innerHTML,w,"ZFRR-melding");
}

// 5. Labels en plaatsaanduiding.
{
  has(html,"Overige beroepsinkomsten van het fiscale huishouden (salaris, winst uit onderneming, vrij beroep; art. 155 IV CGI)","label otherIncome (GK-010)");
  const lbl=html.match(/<label for="otherIncome">([^<]*)<\/label>/)[1];
  ok(!/pensioen/i.test(lbl),"geen bewering over pensioen in het label");
  has(html,"Jaarlijkse kosten voor alle verhuureenheden samen","label Tab 3B (GK-012)");
  has(html,"Bijv. 24600 Ribérac","plaatsaanduiding (GK-017)");
  hasNot(html,"24400","geen 24400 meer");
}

// 6. Compliance per activiteit (GK-013).
{
  const comp=(act,extra)=>{const {t,el}=boot({});Object.assign(t.state.context,{activiteit:act,residentie:"fr"});if(extra)extra(t);t.renderAll();return sec(el("report").innerHTML,"reportComp");};
  const cdh=comp("cdh");
  for(const w of ["maximaal 5 kamers en 15 personen","burgemeester","D324-13","D324-15"])has(cdh,w,"cdh");
  hasNot(cdh,"A18880","cdh: geen meublé-registratieregel");
  const m=comp("meuble_classe");
  for(const w of ["20 mei 2026","27 juli 2026","Service-Public A18880","1 januari 2034","gemeente"])has(m,w,"meublé");
  hasNot(m,"15 personen","meublé: geen cdh-regel");
  const own=comp("own_home");
  for(const w of ["120 dagen","90 dagen"])has(own,w,"hoofdverblijf");
  for(const x of [cdh,m,own])for(const w of ["R814-1","zes maanden","Rookmelder","€ 5.000","oprichtingsjaar"])has(x,w,"algemeen");
  hasNot(m,"CCH L134-10","zonder zwembad geen zwembadregel");
  has(comp("meuble_non",t=>{t.state.project.zwembad="yes";}),"CCH L134-10","zwembadbeveiliging");
}

// 7. ARIA (GK-015). Vanaf de stappenstructuur: nav met aria-current="step" op de huidige stap in plaats van tabs met tabpanel en tabindex.
{
  for(const i of [0,1,2,3,4,5,6,7]){
    has(html,`<section id="stap-${i}" class="stap" aria-labelledby="stap-${i}-kop"`,"sectie "+i+" aria-labelledby");
    has(html,`id="stap-${i}-kop"`,"kop van stap "+i+" bestaat");
  }
  ok(!/role="tab(list|panel)?"/.test(html)&&!/class="tabpane"/.test(html),"geen tabs en tabpanelen meer");
  has(html,'<nav id="nav" class="no-print" aria-label="Stappen">',"nav met naam Stappen");
  const {el}=boot({});
  const nav=el("navList").innerHTML;
  ok((nav.match(/aria-current="step"/g)||[]).length===1,"precies één knop met aria-current=step");
  ok((nav.match(/<button type="button" class="navbtn[^"]*" data-stap="\d"/g)||[]).length===8,"acht knoppen voor stap 0 tot en met 7");
  ok(/data-stap="0"[^>]*aria-current="step"/.test(nav)||/data-stap="1"[^>]*aria-current="step"/.test(nav),"de huidige stap is de eerste of het voorblad");
  for(const id of ["dashMetrics","dashNote","taxResult","mktResult","socialResult","budgetSummary","opexSummary","finSummary","zfrrNote","btwWarn"])ok(new RegExp('id="'+id+'"[^>]*aria-live="polite"').test(html),"aria-live op "+id);
  ok(/id="btwBox" aria-live="polite"/.test(html),"aria-live op btwBox");
}

// 8. Privacytekst (GK-014).
{
  const {el}=boot({});
  const p=el("privacyLine").textContent;
  for(const w of ["blijven in je browser","data.geopf.fr","zelf geladen"])has(p,w,"privacytekst Stap 1 en 2");
  const resetBlock=html.slice(html.indexOf('$("btnReset")'),html.indexOf('$("btnReset")')+400);
  has(resetBlock,"PRIVACY_TEKST","privacytekst bij Reset");
  hasNot(html,"fonts.googleapis.com","geen link naar Google Fonts meer");hasNot(html,"fonts.gstatic.com","geen link naar fonts.gstatic.com meer");has(html,"fonts/poppins-700-latin.woff2","Poppins zelf gehost");has(html,"fonts/mulish-variabel-latin.woff2","Mulish zelf gehost");ok(fs.existsSync(new URL("../fonts/OFL-poppins.txt",import.meta.url))&&fs.existsSync(new URL("../fonts/OFL-mulish.txt",import.meta.url)),"OFL-licentieteksten aanwezig");
}
console.log("GîteKompas V4: "+n+" controles geslaagd.");
