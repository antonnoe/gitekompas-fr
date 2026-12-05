// Regressietests V14 (noodverband na de gebruikersreisaudit): keuzehulpen standaard dicht en één tegelijk open, zijstap herkenbaar,
// startantwoord uit het ingevulde veld, zichtbare meldingen bij teruggevallen waarden, startjaarknop, open beslissingen in tabvolgorde.
// Draaien: node tests/v14.test.mjs (geen netwerk, geen afhankelijkheden). Verwachtingen zijn met de hand bepaald.
// De DOM-kant (dichtklappen, focus, muis en toetsenbord, 390 en 1280 px) staat in tests/browser.test.mjs.
import fs from "node:fs";
const html=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
const config=fs.readFileSync(new URL("../peil-config.js",import.meta.url),"utf8");
const script=html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]));
const init='  load();\n  setTab("t1");\n  renderAll();';
if(!script.includes(init))throw Error("test hook missing");
const expose=script.replace(init,init+'\n  window.test={TAB_NAAR_STAP,HULP,HULP_ROUTE,HULP_BESLUIT,HULP_ZAAD,TAB_NAMEN,state,renderAll,applyInput,taxCompute,socialCompute,marketingCompute,cashflowCompute,fiscalGate,besluitRegels,besluitOpen,besluitDashHtml,hulpHtml,hulpUitkomstHtml,hulpOpenen,hulpIsOpen,hulpSync,hulpIngevuldHtml,hulpVeldId,hulpUitkomst,hulpNeemOver,startjaarConflict,startjaarConflictHtml,startjaarSuggestie,resetMeldingen,clearLocation,GK};');

const RealDate=Date;
const zetJaar=y=>{globalThis.Date=class extends RealDate{constructor(...a){a.length?super(...a):super(RealDate.UTC(y,5,1))}static now(){return RealDate.UTC(y,5,1)}}};
function boot(){
  const win={};new Function("window",config)(win);
  const elements=new Map();
  const make=()=>({value:"",innerHTML:"",textContent:"",hidden:false,style:{},classList:{add(){},remove(){}},addEventListener(){},setAttribute(){},appendChild(){}});
  const doc={getElementById:id=>{if(!ids.has(id))throw Error("DOM id missing "+id);if(!elements.has(id))elements.set(id,make());return elements.get(id)},querySelectorAll:()=>[],createElement:()=>make()};
  const ls={getItem:()=>null,setItem(){},removeItem(){}};
  new Function("window","document","localStorage",expose)(win,doc,ls);
  return {t:win.test,el:id=>elements.get(id)};
}
let n=0;const ok=(v,m)=>{n++;if(!v)throw Error("FOUT: "+m)};
const has=(s,x,m)=>ok(String(s).includes(x),m+" (mist: "+x+")");
const hasNot=(s,x,m)=>ok(!String(s).includes(x),m+" (staat er toch: "+x+")");
const RAW=/(?<![\w-])(unknown|patrimoine|micro|other|yes|no|undefined|NaN|\[object)(?![\w-])/;

try{
zetJaar(2026);

// 1. Hulpen standaard dicht in alle routes; compacte regel met knop; één tegelijk open.
{
  const {t}=boot();
  ok(Object.values(t.HULP_ROUTE).every(r=>!("open" in r)&&(r.regel==="alle"||Array.isArray(r.regel))),"route: alleen regel, nooit open");
  for(const j of ["","explore","start","operate"]){
    const {t,el}=boot();t.state.journey=j;t.renderAll();
    for(const id of Object.keys(t.HULP)){
      const h=t.hulpHtml(id);
      if(h)ok(!/<details[^>]* open/.test(h),j+": hulp "+id+" standaard dicht");
    }
    for(const id of ["a","c","d"]){
      const h=t.hulpHtml(id), regel=j!==""&&/data-hulp-regel/.test(h);
      ok(j===""?!/data-hulp-regel/.test(h):regel&&new RegExp('<button type="button" class="btn" data-hulp-act="open" data-hulp="'+id+'"[^>]*>Help mij kiezen</button>').test(h),j+": compacte regel met knop Help mij kiezen bij "+id);
    }
    ok(!/<details[^>]* open/.test(el("hulp-c").innerHTML)&&!/<details[^>]* open/.test(el("hulp-a").innerHTML),j+": ook in de mount geen open hulp");
  }
  const {t:u}=boot();u.state.journey="explore";
  u.hulpOpenen("a");ok(u.hulpIsOpen("a")&&!u.hulpIsOpen("c"),"a open, c dicht");
  u.hulpOpenen("c");ok(u.hulpIsOpen("c")&&!u.hulpIsOpen("a"),"c openen sluit a");
  const open=Object.keys(u.HULP).filter(k=>u.hulpIsOpen(k));ok(open.length===1&&open[0]==="c","er is er hooguit één open");
  ok(/<details class="help hulp" data-hulp="c" open>/.test(u.hulpHtml("c"))&&!/data-hulp="a" open/.test(u.hulpHtml("a")),"html volgt de open-stand");
  ok(!u.hulpHtml("c").includes("data-hulp-regel"),"geen compacte regel meer als de hulp openstaat");
  u.applyInput("context","residentie","fr");u.hulpOpenen("a");
  ok(!u.hulpHtml("c").includes("data-hulp-regel"),"geen regel bij een genomen beslissing");
}

// 2. Zijstap: kop, korte regel en terugweg in elke hulp.
{
  const {t}=boot();
  Object.assign(t.state.context,{soort:"meuble"});t.renderAll();
  let geteld=0;
  for(const id of Object.keys(t.HULP)){
    const h=t.hulpHtml(id);if(!h)continue;geteld++;
    has(h,'<h4 class="hulp-zijstap">Zijstap: help mij kiezen</h4>',id+": kop Zijstap");
    has(h,"Wat je hier invult, komt na Neem over in je profiel.",id+": korte regel");
    const vid=t.hulpVeldId(id);ok(vid&&ids.has(vid),id+": veld "+vid+" bestaat in de pagina");
    has(h,'<a href="#'+vid+'" data-hulp-terug="'+vid+'"',id+": link naar het veld");
    has(h,"Terug naar "+t.HULP_BESLUIT[id].naam,id+": Terug naar <veldnaam>");
    ok(h.indexOf("hulp-terug")>h.indexOf("</fieldset>")||t.HULP[id].vragen.length===0,id+": terugweg staat onderaan");
  }
  ok(geteld===Object.keys(t.HULP).length,"alle "+geteld+" hulpen getoond");
  ok(/\.hulp \.hulp-zijstap\{/.test(html)&&!/class="modal|role="dialog"|aria-modal/.test(html),"zijstap is tekst en styling, geen modal");
}

// 3. Startantwoord uit het veld; veld wint; wijkt af verdwijnt als ze gelijk zijn.
{
  const {t}=boot();
  // Standaardwaarde zonder eigen keuze: geen banner, geen startantwoord.
  t.hulpOpenen("btw");
  ok(t.state.hulp.antw["btw.q1"]===undefined&&t.hulpIngevuldHtml("btw")==="","btwBasis op de standaardwaarde: niets ingelezen, geen banner");
  t.applyInput("tax","btwBasis","incl");
  t.hulpOpenen("a");t.hulpOpenen("btw");
  ok(t.state.hulp.antw["btw.q1"]==="incl","btw: startantwoord uit het veld");
  const h=t.hulpHtml("btw");
  has(h,'<strong>Je hebt dit al ingevuld:</strong> Inclusief btw','btw: Je hebt dit al ingevuld met leesbare waarde');
  ok(/value="incl"[^>]*checked/.test(h),"btw: het antwoord staat al aangevinkt");
  ok(h.indexOf("Je hebt dit al ingevuld")<h.indexOf("<fieldset"),"de melding staat boven de vragen");
  // Eigen afwijkend antwoord: het veld verandert niet, de hulp meldt dat het afwijkt.
  t.state.hulp.antw["btw.q1"]="excl";
  let u=t.hulpUitkomstHtml("btw");
  has(u,"Je veld wijkt af van dit antwoord","afwijking gemeld");ok(t.state.tax.btwBasis==="incl","het veld is niet overschreven");
  has(u,'data-hulp-act="neem"',"Neem over beschikbaar");
  // Het veld wint: wijzigt het veld, dan volgt het antwoord bij het volgende renderen van de open hulp.
  t.applyInput("tax","btwBasis","excl");t.renderAll();
  ok(t.state.hulp.antw["btw.q1"]==="excl","veld gewijzigd: antwoord volgt het veld");
  u=t.hulpUitkomstHtml("btw");hasNot(u,"wijkt af","melding wijkt af verdwijnt als hulp en veld gelijk zijn");has(u,"Je veld komt overeen","veld komt overeen");
  // Een afwijkend eigen antwoord blijft staan zolang het veld niet verandert.
  t.state.hulp.antw["btw.q1"]="incl";t.renderAll();
  ok(t.state.hulp.antw["btw.q1"]==="incl","eigen antwoord blijft staan zolang het veld gelijk blijft");
  // Neem over verandert de hulp-antwoorden niet.
  ok(t.hulpNeemOver("btw")&&t.state.tax.btwBasis==="incl"&&t.state.hulp.antw["btw.q1"]==="incl","Neem over zet het veld, het antwoord blijft");
  hasNot(t.hulpUitkomstHtml("btw"),"wijkt af","na Neem over geen afwijking meer");
}
{
  // Alle genoemde velden: prijs, bezetting, classificatie, huishouden, regime, residentie, sociaal, soort.
  const {t}=boot();
  t.applyInput("marketing","prijsBron","platform");t.applyInput("marketing","bezettingBron","eigen_historie");
  t.applyInput("context","soort","meuble");t.applyInput("context","classificatie","voorgenomen");
  t.applyInput("tax","householdScope","yes");t.applyInput("tax","regime","reel");
  t.applyInput("context","residentie","non");t.applyInput("context","sociaal","eea");
  for(const [id,q,w] of [["prijs","q1","platform"],["bezetting","q1","eigen_historie"],["b","q1","aangevraagd"],["d2","q1","ja"],["e","q1","ja"]]){
    t.hulpOpenen(id);ok(t.state.hulp.antw[id+"."+q]===w,id+": startantwoord "+w);
  }
  const waarde={a:"Meublé de tourisme",b:"Voorgenomen of aangevraagd",c:"Niet-resident",d:"Ander EU/EER-stelsel",f:"Régime réel",prijs:"Boekingsplatform",bezetting:"Eigen ervaring of eigen boekingen"};
  for(const [id,w] of Object.entries(waarde)){const h=t.hulpHtml(id);has(h,"Je hebt dit al ingevuld:",id+": banner");has(h,w,id+": leesbare waarde "+w);ok(!RAW.test(h.match(/hulp-ingevuld[^>]*>([\s\S]*?)<\/p>/)[1].replace(/<[^>]*>/g,"")),id+": geen ruwe waarde in de banner");}
  // Leeg of standaard: geen banner.
  const v=boot().t;for(const id of ["a","c","d","f","btw","prijs"])ok(!/hulp-ingevuld/.test(v.hulpHtml(id)),id+": geen banner zonder eigen keuze");
  // Bedragen veranderen niet door het inlezen of openen.
  const som=x=>JSON.stringify([x.taxCompute().chosenBase,x.taxCompute().chosen,x.cashflowCompute(),x.socialCompute(),x.marketingCompute().mid.grossTotal]);
  const x=boot().t,y=boot().t;for(const o of [x,y]){o.applyInput("context","soort","meuble");o.applyInput("context","classificatie","geclassificeerd");o.applyInput("tax","btwBasis","incl");}
  const voor=som(y);x.hulpOpenen("btw");x.hulpOpenen("b");x.renderAll();ok(som(x)===voor,"hulp openen en inlezen wijzigt geen bedrag");
}

// 4. Geen stille resets: zichtbare melding met reden, zonder ruwe waarden.
{
  const {t,el}=boot();
  t.applyInput("tax","socialMode","micro");
  t.applyInput("context","start","2026-08");t.renderAll();
  let m=el("resetSocialMode");
  ok(t.state.tax.socialMode==="","de reset zelf blijft bestaan");
  ok(m.style.display==="block"&&m.innerHTML.includes("Teruggezet"),"melding bij het veld zichtbaar");
  has(m.innerHTML,"Franse micro-social","melding noemt de eerdere keuze in woorden");
  has(m.innerHTML,"omdat je de startmaand wijzigde; kies opnieuw","melding noemt de reden");
  has(m.innerHTML,'data-reset-hulp="d2" data-reset-veld="socialMode">Help mij kiezen</button>',"knop naar de hulp");
  ok(!RAW.test(m.innerHTML.replace(/<[^>]*>/g,"")),"geen ruwe enumwaarde in de tekst");
  // Elke oorzaak geeft een melding met eigen reden.
  const oorzaken=[["context","residentie","fr","je residentie wijzigde"],["context","sociaal","eea","je sociaal stelsel wijzigde"],["context","soort","cdh","het type activiteit"],["tax","householdScope","yes","de keuze over de ontvangsten van het huishouden"],["tax","status","lmp","de verhuurstatus"],["tax","regime","reel","het fiscale regime"],["tax","startjaar","start","het startjaar"],["tax","omzetBron","mid","de omzetbron"]];
  for(const [r,k,w,reden] of oorzaken){
    const b=boot();b.t.applyInput("tax","socialMode","patrimoine");b.t.applyInput(r,k,w);b.t.renderAll();
    ok(b.t.state.tax.socialMode===""&&b.el("resetSocialMode").innerHTML.includes(reden),k+": melding met reden "+reden);
    ok(!RAW.test(b.el("resetSocialMode").innerHTML.replace(/<[^>]*>/g,"")),k+": geen ruwe waarde");
  }
  // Eigen keuze haalt de melding weg; leeg veld geeft nooit een melding.
  t.applyInput("tax","socialMode","patrimoine");t.renderAll();ok(el("resetSocialMode").style.display==="none"&&el("resetSocialMode").innerHTML==="","eigen keuze: melding weg");
  const l=boot();l.t.applyInput("context","start","2026-08");l.t.renderAll();ok(l.el("resetSocialMode").style.display==="none","niets teruggevallen: geen melding");
  // Met begeleiding uit verwijst de knop naar het veld.
  const u=boot();u.t.applyInput("tax","socialMode","micro");u.t.state.hulp.modus="uit";u.t.applyInput("tax","status","lmp");u.t.renderAll();
  has(u.el("resetSocialMode").innerHTML,"Naar het veld","begeleiding uit: knop naar het veld");
  // ZFRR-voorwaarden bij een andere startmaand.
  const z=boot();z.t.applyInput("context","start","2026-03");z.t.applyInput("tax","zfrrVoorwaarden","yes");
  ok(z.t.state.tax.zfrrVoorwaarden==="yes","voorwaarden overgenomen");
  z.t.applyInput("context","start","2026-09");z.t.renderAll();
  ok(z.t.state.tax.zfrrVoorwaarden==="unknown"&&z.t.state.tax.zfrrConfirmedV2===false,"ZFRR-reset blijft bestaan");
  const zm=z.el("resetZfrr");
  ok(zm.style.display==="block","ZFRR-melding zichtbaar");has(zm.innerHTML,"Je ZFRR-voorwaarden (alle voorwaarden vervuld) zijn teruggezet omdat je de startmaand wijzigde; kies opnieuw.","ZFRR-melding met reden");
  has(zm.innerHTML,'data-reset-hulp="zfrr"',"knop naar de ZFRR-hulp");ok(!RAW.test(zm.innerHTML.replace(/<[^>]*>/g,"")),"geen ruwe waarde in de ZFRR-melding");
  z.t.applyInput("tax","zfrrVoorwaarden","no");z.t.renderAll();ok(z.el("resetZfrr").style.display==="none","eigen keuze haalt de ZFRR-melding weg");
  const z2=boot();z2.t.applyInput("context","start","2026-09");z2.t.renderAll();ok(z2.el("resetZfrr").style.display==="none","ZFRR stond al op Onbekend: geen melding");
  // Adres wijzigen zet de ZFRR-gegevens terug, met melding.
  const a=boot();a.t.state.tax.zfrrOk="yes";a.t.applyInput("tax","zfrrVoorwaarden","yes");a.t.clearLocation("adres");a.t.renderAll();
  ok(a.el("resetZfrr").innerHTML.includes("omdat je het adres wijzigde")&&a.el("resetZfrr").innerHTML.includes("zonebevestiging"),"adres wijzigen: melding met reden en zone");
  ok(ids.has("resetSocialMode")&&ids.has("resetZfrr")&&!/id="reset(SocialMode|Zfrr)"[^>]*>[\s\S]{0,40}aria-live/.test("")&&/id="resetZfrr"[^>]*role="status"/.test(html),"meldingvlakken bestaan met role=status");
}

// 5. Startjaar: knop alleen op klik, nooit stil; blokkade blijft.
{
  const {t,el}=boot();
  Object.assign(t.state.context,{start:"2026-08"});t.state.tax.startjaar="nee";t.renderAll();
  ok(t.startjaarSuggestie()==="start","suggestie bij startmaand dit jaar: start");
  for(const id of ["startConflict","startjaarWarn"]){
    ok(el(id).style.display==="block","melding zichtbaar in "+id);
    has(el(id).innerHTML,'data-startjaar-zet="start"',id+": knop met de suggestie");
    has(el(id).innerHTML,"Zet startjaar op &ldquo;Ja, dit is het startjaar&rdquo;",id+": knoptekst");
  }
  ok(t.state.tax.startjaar==="nee","er is niets stil gewijzigd");
  ok(t.fiscalGate().reasons.some(r=>r.code==="startjaar"),"blokkade blijft zolang de tegenstrijdigheid bestaat");
  ok(/id="startConflict"/.test(html)&&html.indexOf('id="startConflict"')<html.indexOf('id="stap-3"')&&html.indexOf('id="startConflict"')>html.indexOf('id="stap-2"'),"melding staat in stap 2 (start van de exploitatie)");
  t.applyInput("tax","startjaar","start");t.renderAll();
  ok(el("startConflict").style.display==="none"&&el("startjaarWarn").style.display==="none"&&el("startConflict").innerHTML==="","na het zetten verdwijnt de melding in beide tabs");
  ok(!t.fiscalGate().reasons.some(r=>r.code==="startjaar"),"blokkade weg na de keuze");
  Object.assign(t.state.context,{start:`${2025}-03`});t.renderAll();
  has(el("startConflict").innerHTML,'data-startjaar-zet="na"',"startmaand vorig jaar: knop voor het jaar na het startjaar");
  has(el("startConflict").innerHTML,"Nee, het jaar na het startjaar","label in woorden");
  Object.assign(t.state.context,{start:""});t.renderAll();ok(el("startConflict").style.display==="none","zonder startmaand geen melding");
}

// 6. Open beslissingen: tabvolgorde, kleine tabkoppen, tabnaam per rij.
{
  const {t,el}=boot();
  // De tabbalk is een stappennavigatie geworden; TAB_NAMEN (de oude tabnamen in de open beslissingen) blijft tot pakket 2 ongewijzigd.
  ok(Object.keys(t.TAB_NAMEN).length===7&&Object.keys(t.TAB_NAAR_STAP).join()===Object.keys(t.TAB_NAMEN).join(),"elke oude tab heeft een stap (TAB_NAAR_STAP)");
  const d=el("dashOpen").innerHTML;
  const tabsInDash=[...d.matchAll(/data-ga-tab="(t\d)"/g)].map(m=>m[1]);
  ok(tabsInDash.length>=5&&JSON.stringify(tabsInDash)===JSON.stringify([...tabsInDash].sort()),"chips staan in tabvolgorde (Tab 1 eerst): "+tabsInDash);
  ok(tabsInDash[0]==="t1","Tab 1 eerst");
  const koppen=[...d.matchAll(/<h3 class="dash-tabkop">([^<]+)<\/h3>/g)].map(m=>m[1]);
  ok(koppen.length>=2&&koppen[0]==="Tab 1: Profiel"&&new Set(koppen).size===koppen.length,"kleine tabkop per tab: "+koppen);
  const knoppen=[...d.matchAll(/<button type="button" class="chip"[\s\S]*?<\/button>/g)].map(m=>m[0]);
  ok(knoppen.length===tabsInDash.length&&knoppen.every(b=>/<span class="chip-tab">Tab \d: [^<]+<\/span>/.test(b)),"elke chip noemt de tabnaam");
  ok((d.match(/<ul class="dash-open">/g)||[]).length===koppen.length,"één lijst per tabkop");
  // Open beslissingen zijn dezelfde als voorheen (alleen gegroepeerd).
  const open=t.besluitOpen(t.besluitRegels()).map(r=>r.id).sort().join();
  ok([...d.matchAll(/data-besluit="([^"]+)"/g)].map(m=>m[1]).sort().join()===open,"zelfde open beslissingen, alleen in tabvolgorde");
  ok(!/\.dash-open\{[^}]*display:flex/.test(html)&&!/\.dash-open \.chip\{[^}]*border-radius:(10|999)/.test(html),"opmaak: geen pillen of tabvorm");
}

// 7. Geen lange streepjes in nieuwe teksten.
{
  const {t}=boot();Object.assign(t.state.context,{soort:"meuble"});t.applyInput("tax","btwBasis","incl");t.renderAll();
  const alles=Object.keys(t.HULP).map(id=>t.hulpHtml(id)).join("")+boot().el("dashOpen").innerHTML;
  ok(!/—|–/.test(alles),"geen lange streepjes in hulp en dashboard");
}

console.log("GîteKompas V14: "+n+" controles geslaagd.");
}finally{globalThis.Date=RealDate;}
