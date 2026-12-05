// Regressietests V8 (WP1): keuzehulppatroon, schema 3 met migratie, soort en classificatie met afgeleide activiteit, keuzehulp A en B,
// voorgenomen classificatie telt nooit mee, vergelijking met identieke aannames (runAs), load()-whitelist.
// Draaien: node tests/v8.test.mjs (geen netwerk, geen afhankelijkheden). Verwachtingen zijn met de hand berekend.
import fs from "node:fs";
const html=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
const config=fs.readFileSync(new URL("../peil-config.js",import.meta.url),"utf8");
const script=html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]));
const init='  load();\n  setTab("t1");\n  renderAll();';
if(!script.includes(init))throw Error("test hook missing");
const expose=script.replace(init,init+'\n  window.test={state,renderAll,applyInput,taxCompute,socialCompute,lmpCheck,fiscalGate,hasTab1,hasTab3,runAs,activiteitUit,statusBadge,statusBadgeCode,statusVan,hulpUitkomst,hulpUitkomstHtml,hulpHtml,hulpAntwoorden,hulpKies,hulpWerk,hulpWis,hulpTekst,hulpCond,classificatieVergelijking,voorgenomenNoot,HULP,HULP_DREMPELS,STATUS,STATUSVELDEN,ENUMS,SCHEMA};');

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
  return {t:win.test,el:id=>elements.get(id),store};
}
let n=0;const ok=(v,m)=>{n++;if(!v)throw Error("FOUT: "+m)};
const sec=(h,id)=>{const a=h.indexOf('id="'+id+'"'),b=h.indexOf('<!--/'+id+'-->');if(a<0||b<a)throw Error('sectie ontbreekt: '+id);return h.slice(a,b);};
const near=(a,b,m,tol=0.01)=>ok(typeof a==="number"&&Math.abs(a-b)<=tol,m+" (kreeg "+a+", verwacht "+b+")");
const has=(s,x,m)=>ok(String(s).includes(x),m+" (mist: "+x+")");
const hasNot=(s,x,m)=>ok(!String(s).includes(x),m+" (staat er toch in: "+x+")");
const strip=s=>String(s).replace(/<[^>]*>/g,"").replace(/&amp;/g,"&").replace(/&#39;|&#x27;|&#039;/g,"'");
const codes=t=>t.fiscalGate().reasons.map(r=>r.code);

// Volledig bevestigd profiel (klok 2026): 365 dagen x 40% = 146 nachten x 100 = 14.600 omzet, kanaalkosten 10% = 1.460, kosten 1.000.
// Geclassificeerd (abattement 50%): micro-basis 14.600 - 7.300 = 7.300; sociaal 18,6% = 1.357,80.
// Niet geclassificeerd (abattement 30%, grens 15.000, omzet vorig jaar 10.000 onder de grens): 14.600 - 4.380 = 10.220; sociaal 18,6% = 1.900,92.
const volledig=(t,soort="meuble",klas="geclassificeerd")=>{
  t.applyInput("context","soort",soort);t.applyInput("context","classificatie",klas);
  Object.assign(t.state.context,{residentie:"fr",sociaal:"fr",start:"2024-12",adres:"test",confirmedAddress:"test",commune:"test",insee:"12345"});
  Object.assign(t.state.project,{confirmed:"yes",eigenGebruik:0,unitCount:1});
  Object.assign(t.state.financials,{confirmed:"yes",opexEnergie:1000});
  Object.assign(t.state.marketing,{confirmed:"yes",avgPrice:100,occMid:40,occLow:20,occHigh:60,shareAirbnb:100,shareBooking:0,shareDirect:0,feeAirbnb:10,blockDays:0});
  Object.assign(t.state.tax,{omzetBron:"mid",regime:"micro",omzetVorig:10000,householdScope:"yes",socialMode:"patrimoine",startjaar:"nee",btwBasis:"excl"});
};
const W0=t=>Object.keys(t.hulpWerk).forEach(k=>delete t.hulpWerk[k]);
const antwoord=(t,id,o)=>{Object.entries(o).forEach(([q,v])=>{t.hulpWerk[id+"."+q]=v;});};

try{
zetJaar(2026);

// 1. Structuur van de data en het patroon.
{
  const {t}=boot();
  ok(t.SCHEMA===4,"schemaversie 4");
  ok(JSON.stringify(Object.keys(t.STATUS))===JSON.stringify(["feit","bevestigd","aanname","voorgenomen","onbekend","nvt"]),"STATUS: zes codes in één constante");
  ok(t.STATUS.bevestigd==="Door gebruiker bevestigd"&&t.STATUS.voorgenomen==="Voorgenomen"&&t.STATUS.onbekend==="Nog onbekend","statuslabels zoals in het ontwerp");
  for(const id of Object.keys(t.HULP)){
    const h=t.HULP[id];
    ok(ids.has(h.mount)&&ids.has(h.uitkomstMount),"mount-id's van hulp "+id+" bestaan in de HTML");
    ok(new RegExp('id="'+h.uitkomstMount+'"[^>]*role="status"[^>]*aria-live="polite"').test(html),"uitkomstvlak "+id+" heeft role=status en aria-live=polite in de HTML");
    ok(h.bron.length>0&&h.bron.every(b=>b.t&&/^\d{4}-\d{2}-\d{2}$/.test(b.d)),"hulp "+id+": elke bron met datum");
    // Prijs en bezetting zijn sinds pakket 3 pure uitleg bij het veld (geen vragen, geen regels, geen uitkomst).
    if(h.regels.length)ok(Object.keys(h.uitkomsten).length>0&&h.regels.at(-1).als===undefined&&h.uitkomsten[h.regels.at(-1).uitkomst],"hulp "+id+": laatste regel is de terugval");
    else ok(h.vragen.length===0&&Object.keys(h.uitkomsten).length===0,"hulp "+id+": zonder regels ook zonder vragen en uitkomsten");
    h.regels.forEach(r=>ok(Object.hasOwn(h.uitkomsten,r.uitkomst),"regel verwijst naar bestaande uitkomst "+r.uitkomst));
    for(const [k,u] of Object.entries(h.uitkomsten)){
      ok(Object.hasOwn(t.STATUS,u.status),"uitkomst "+id+"."+k+" heeft een bekende status");
      for(const d of u.doorgifte){
        const [r,key]=d.pad.split(".");
        ok(t.STATUSVELDEN.includes(d.pad)&&t.ENUMS[r][key].includes(d.waarde),"doorgifte "+d.pad+"="+d.waarde+" is een toegestane waarde");
      }
    }
    h.vragen.forEach(q=>ok(Array.isArray(q.opties)||q.type==="jnw"||q.type==="getal","vraag "+q.id+" heeft opties"));
  }
  // Guard: geen getal in een voorwaarde (alleen via ref of drempel) en geen getal met eenheid in tekst buiten tokens en bronvelden.
  const walkCond=(c)=>{if(!c||typeof c!=="object")return;Object.entries(c).forEach(([k,v])=>{if(k==="all"||k==="any")v.forEach(walkCond);else if(k==="not")walkCond(v);else if(k==="gt"||k==="lt")ok(typeof v==="object"&&(v.ref||v.drempel),"vergelijking gebruikt ref of drempel, geen literal");else ok(typeof v==="string"||(Array.isArray(v)&&v.every(x=>typeof x==="string")),"voorwaarde bevat alleen tekstwaarden: "+k);});};
  const teksten=[];
  for(const h of Object.values(t.HULP)){
    walkCond(h.toon);walkCond(h.poort&&h.poort.als);h.regels.forEach(r=>walkCond(r.als));h.vragen.forEach(q=>walkCond(q.toon));
    teksten.push(h.titel,h.intro,...(h.buitenRekenmotor||[]),...(h.uitleg||[]).flatMap(x=>[x.kop,x.tekst]));
    h.vragen.forEach(q=>teksten.push(q.tekst,q.waarom,q.controle,...(q.opties||[]).map(o=>o.l)));
    Object.values(h.uitkomsten).forEach(u=>teksten.push(u.kop,u.tekst));
  }
  const kaal=teksten.filter(Boolean).map(x=>x.replace(/\{\{[dg]\.[A-Za-z0-9_.]+\}\}/g,"TOKEN"));
  kaal.forEach(x=>{ok(!/\d+[.,]?\d*\s*(%|€|euro|jaar|dagen|maanden|kamers|personen|nachten|gasten)/i.test(x),"geen getal met eenheid in hulptekst: "+x.slice(0,60));ok(!/[—–]/.test(x),"geen lange streepjes: "+x.slice(0,40));});
  teksten.filter(Boolean).forEach(x=>{(x.match(/\{\{[dg]\.[A-Za-z0-9_.]+\}\}/g)||[]).forEach(tok=>ok(t.hulpTekst(tok)!=="?","token wordt opgelost: "+tok));ok(!t.hulpTekst(x).includes("{{"),"geen onopgeloste token");});
  for(const [k,d] of Object.entries(t.HULP_DREMPELS))ok(Number.isFinite(d.waarde)&&d.bron&&/^\d{4}-\d{2}-\d{2}$/.test(d.datum),"HULP_DREMPELS."+k+" heeft bron en datum");
  has(t.hulpTekst("Maximaal {{d.cdhMaxKamers}} kamers"),"Maximaal 5 kamers","token uit HULP_DREMPELS");
  has(t.hulpTekst("{{g.SOCIAL.lmpThreshold}}"),"23.000","token uit GK_CONFIG");
  has(t.hulpTekst("<b>{{d.cdhMaxPersonen}}"),"&lt;b&gt;15","tekst wordt geëscaped");
  // Statuslabels komen uit STATUS en staan als tekst, niet alleen als kleur.
  for(const [c,l] of Object.entries(t.STATUS))ok(strip(t.statusBadgeCode(c))===l&&t.statusBadgeCode(c).includes('class="status s-'+c+'"'),"statusbadge "+c);
  ok(t.statusBadgeCode("onzin")===""&&t.statusBadgeCode("__proto__")==="","onbekende statuscode geeft geen badge");
  // Hulpgebieden staan in Stap 1 en 2 en het script gebruikt geen eval of new Function.
  ok(!/\beval\(|new Function\(/.test(script),"geen eval of new Function in de tool");
}

// 2. activiteitUit: alle combinaties. Alleen geclassificeerd geeft meuble_classe.
{
  const {t}=boot();
  const verwacht={meuble:{"":"",geclassificeerd:"meuble_classe",voorgenomen:"meuble_non",geen:"meuble_non",nog_niet:"meuble_non"},cdh:{},own_home:{},"":{}};
  for(const k of ["","geclassificeerd","voorgenomen","geen","nog_niet"]){
    ok(t.activiteitUit("meuble",k)===verwacht.meuble[k],"meuble + '"+k+"'");
    ok(t.activiteitUit("cdh",k)==="cdh"&&t.activiteitUit("own_home",k)==="own_home","cdh en own_home zijn onafhankelijk van classificatie ("+k+")");
    ok(t.activiteitUit("",k)==="","zonder soort geen activiteit ("+k+")");
  }
}

// 3. applyInput: afgeleide activiteit, voorgenomen is exact gelijk aan geen, nog_niet blokkeert, resets.
{
  const {t,el}=boot();
  volledig(t,"meuble","geclassificeerd");t.renderAll();
  ok(t.state.context.activiteit==="meuble_classe"&&t.hasTab1(),"meuble + geclassificeerd: meuble_classe, Stap 1 en 2 afgerond");
  ok(t.fiscalGate().ok,"poort open");
  near(t.taxCompute().chosenBase,7300,"geclassificeerd: micro-basis 7.300");
  near(t.socialCompute().amount,1357.8,"geclassificeerd: sociale lasten 1.357,80");
  t.applyInput("context","classificatie","geen");t.renderAll();
  ok(t.state.context.activiteit==="meuble_non","geen: meuble_non");
  ok(t.state.tax.socialMode==="","wijziging van de afgeleide activiteit wist het sociaal regime (bestaande reset blijft werken)");
  t.state.tax.socialMode="patrimoine";
  near(t.taxCompute().chosenBase,10220,"niet geclassificeerd: micro-basis 10.220");
  near(t.socialCompute().amount,1900.92,"niet geclassificeerd: sociale lasten 1.900,92");
  const geen=JSON.stringify({tc:t.taxCompute(),sc:t.socialCompute(),g:t.fiscalGate(),lmp:t.lmpCheck()});
  t.applyInput("context","classificatie","voorgenomen");
  ok(t.state.tax.socialMode==="patrimoine","voorgenomen na geen wijzigt de activiteit niet en wist het sociaal regime niet");
  t.renderAll();
  ok(t.state.context.activiteit==="meuble_non","voorgenomen: meuble_non (nooit meuble_classe)");
  const voor=JSON.stringify({tc:t.taxCompute(),sc:t.socialCompute(),g:t.fiscalGate(),lmp:t.lmpCheck()});
  ok(voor===geen,"voorgenomen geeft exact dezelfde uitkomst als geen (belasting, sociaal, poort, LMP)");
  ok(t.fiscalGate().ok&&!codes(t).includes("classificatie"),"voorgenomen geeft geen poortreden");
  has(el("taxResult").innerHTML,"Voorgenomen:","Stap 6 toont de vaste noot bij voorgenomen");
  has(el("taxResult").innerHTML,"telt niet mee","noot zegt dat het niet meetelt");
  has(strip(el("taxResult").innerHTML),"€ 10.220","bedrag in Stap 6 volgt niet-geclassificeerd");
  has(el("contextCard").innerHTML,"Voorgenomen","contextkaart toont Voorgenomen als statuslabel");
  has(sec(el("report").innerHTML,"reportKV"),"telt niet mee","rapport bevat de noot");
  ok(t.statusVan("context.classificatie")==="voorgenomen","status voorgenomen na keuze in het veld");
  // nog_niet: niet vastgesteld.
  t.applyInput("context","classificatie","nog_niet");t.renderAll();
  ok(t.state.context.activiteit==="meuble_non"&&t.hasTab1(),"nog_niet rekent niet gunstig (meuble_non) en laat Stap 1 en 2 afgerond");
  ok(codes(t).includes("classificatie")&&!t.fiscalGate().ok,"nog_niet: poortreden classificatie");
  has(el("taxResult").innerHTML,"Niet vastgesteld","Stap 6: Niet vastgesteld bij nog_niet");
  has(el("taxResult").innerHTML,"classificatie van het meublé is nog niet besloten","reden zichtbaar");
  hasNot(strip(el("taxResult").innerHTML),"€ 10.220","geen bedrag bij nog_niet");
  ok(t.socialCompute().amount===null,"geen sociale lasten bij nog_niet");
  ok(t.statusVan("context.classificatie")==="onbekend","status onbekend bij nog_niet");
  // classificatie leeg bij meublé: onvolledig.
  t.applyInput("context","classificatie","");
  ok(t.state.context.activiteit===""&&!t.hasTab1()&&t.statusVan("context.classificatie")==="onbekend","meuble zonder classificatie: Stap 1 en 2 onvolledig, Nog onbekend");
  // cdh en own_home: classificatie speelt niet mee, ook niet in de poort.
  t.applyInput("context","classificatie","nog_niet");t.applyInput("context","soort","cdh");t.renderAll();
  ok(t.state.context.activiteit==="cdh"&&!codes(t).includes("classificatie"),"cdh: activiteit cdh, classificatie nog_niet geeft geen poortreden");
  t.applyInput("context","soort","own_home");ok(t.state.context.activiteit==="own_home","own_home");
  t.applyInput("context","soort","");ok(t.state.context.activiteit===""&&t.statusVan("context.soort")==="onbekend","soort leeg: activiteit leeg");
  // Handmatige wijziging zet status bevestigd; Onbekend-waarden geven Nog onbekend.
  t.applyInput("context","soort","meuble");ok(t.statusVan("context.soort")==="bevestigd","handmatige keuze: Door gebruiker bevestigd");
  t.applyInput("context","sociaal","unknown");ok(t.statusVan("context.sociaal")==="onbekend","sociaal Onbekend: Nog onbekend");
  t.applyInput("context","sociaal","fr");ok(t.statusVan("context.sociaal")==="bevestigd","sociaal fr: bevestigd");
  ok(strip(t.statusBadge("context.sociaal"))==="Door gebruiker bevestigd","statusBadge toont het label als tekst");
}

// 4. Vergelijking met identieke aannames via runAs; state blijft ongewijzigd.
{
  const {t,el}=boot();
  volledig(t,"meuble","voorgenomen");t.renderAll();
  const voor=JSON.stringify(t.state);
  const v=t.classificatieVergelijking();
  ok(JSON.stringify(t.state)===voor,"state na de vergelijking identiek");
  ok(v.zonder.klas==="voorgenomen"&&v.met.klas==="geclassificeerd","twee kolommen: voorgenomen (rekent als niet geclassificeerd) en geclassificeerd");
  near(v.zonder.abatt,0.3,"abattement niet geclassificeerd 30%");near(v.met.abatt,0.5,"abattement geclassificeerd 50%");
  ok(v.zonder.limit===15000&&v.met.limit===83600,"omzetgrenzen 15.000 en 83.600 uit Peil");
  near(v.zonder.basis,10220,"basis zonder classement 10.220");near(v.met.basis,7300,"basis met classement 7.300");
  near(v.zonder.sociaal,1900.92,"sociaal zonder 1.900,92");near(v.met.sociaal,1357.8,"sociaal met 1.357,80");
  // Identieke aannames: binnen runAs verschillen alleen classificatie en afgeleide activiteit.
  const snaps=[];
  ["voorgenomen","geclassificeerd"].forEach(k=>t.runAs({context:{classificatie:k,activiteit:t.activiteitUit("meuble",k)}},()=>snaps.push(JSON.parse(JSON.stringify(t.state)))));
  const diff=[];for(const r of Object.keys(snaps[0]))for(const k of Object.keys(snaps[0][r]||{}))if(JSON.stringify(snaps[0][r][k])!==JSON.stringify(snaps[1][r][k]))diff.push(r+"."+k);
  ok(JSON.stringify(diff.sort())===JSON.stringify(["context.activiteit","context.classificatie"]),"alleen classificatie en afgeleide activiteit verschillen: "+diff.join(","));
  // runAs herstelt ook bij een fout en slaat niets op.
  const stored=JSON.stringify(t.state);let fout=false;
  try{t.runAs({context:{soort:"cdh"},tax:{omzet:1}},()=>{throw Error("boem")})}catch(e){fout=true}
  ok(fout&&JSON.stringify(t.state)===stored,"runAs herstelt na een fout");
  // Weergave in de uitkomst: voorgenomen, niet in de berekening, geen advies.
  const stored2=JSON.stringify(t.state);
  ok(t.state.context.classificatie==="voorgenomen"&&t.statusVan("context.classificatie")==="voorgenomen","B: veld voorgenomen draagt de status Voorgenomen");
  const h=t.hulpHtml("b"),tekst=strip(h);
  has(h,"Voorgenomen: telt niet mee in de berekening","B: uitleg bij het veld, met vergelijking");
  has(tekst,"€ 10.220","vergelijking toont 10.220");has(tekst,"€ 7.300","vergelijking toont 7.300");has(tekst,"€ 1.901","sociaal zonder");has(tekst,"€ 1.358","sociaal met");
  has(h,"s-voorgenomen","kolom geclassificeerd draagt het label Voorgenomen");
  has(tekst,"niet in de berekening","vergelijking zegt dat het niet in de berekening zit");
  hasNot(tekst.toLowerCase(),"lager is beter","geen oordeel");
  ok(JSON.stringify(t.state)===stored2,"weergave wijzigt de state niet");
  // Onvolledig profiel: geen bedragen, wel de reden.
  const b=boot();b.t.applyInput("context","soort","meuble");b.t.applyInput("context","classificatie","voorgenomen");
  const th=strip(b.t.hulpHtml("b"));
  has(th,"Niet vastgesteld","onvolledig profiel: Niet vastgesteld in de vergelijking");hasNot(th,"€ 10.220","geen bedrag zonder vaststelling");has(th,"30%","parameters (abattement) blijven zichtbaar");
}

// 5. Keuzehulp A.
{
  const {t,el}=boot();
  ok(t.hulpUitkomst("a")===null&&t.hulpUitkomstHtml("a")==="","zonder antwoorden geen uitkomst");
  const A=(o)=>{W0(t);antwoord(t,"a",o);return t.hulpUitkomst("a");};
  let u=A({q1:"ja",q2:"ja",q3:"ja"});
  ok(u.key==="cdh"&&u.doorgifte[0].pad==="context.soort"&&u.doorgifte[0].waarde==="cdh"&&u.status==="bevestigd","ja, ja, ja: chambre d'hôtes");
  u=A({q1:"ja",q2:"ja",q3:"nee"});ok(u.key==="buiten"&&u.doorgifte.length===0&&u.status==="nvt","boven het maximum: buiten de rekenmotor, geen doorgifte");
  u=A({q1:"ja",q2:"nee",q4:"nee"});ok(u.key==="meuble"&&u.doorgifte[0].waarde==="meuble","geen ontbijt in de prijs, geen hoofdverblijf: meublé");
  u=A({q1:"nee",q4:"ja"});ok(u.key==="own_home"&&u.status==="aanname"&&u.onzeker===true,"hoofdverblijf tijdelijk verhuurd: eigen woning, als aanname");
  u=A({q1:"nee",q4:"nee"});ok(u.key==="meuble","geen kamers in eigen huis, geen hoofdverblijf: meublé");
  u=A({q1:"weet_niet"});ok(u.key==="onbekend"&&u.doorgifte.length===0,"weet ik niet: geen voorstel");
  u=A({q1:"ja",q2:"weet_niet"});ok(u.key==="onbekend","weet niet bij het ontbijt: geen voorstel, geen gunstige aanname");
  u=A({q1:"ja",q2:"ja",q3:"weet_niet"});ok(u.key==="onbekend"&&u.doorgifte.length===0,"weet niet bij de grenzen: geen cdh");
  u=A({q1:"nee",q4:"weet_niet"});ok(u.key==="onbekend","weet niet bij hoofdverblijf: geen voorstel");
  u=A({q1:"ja"});ok(u.key==="open","nog niet alles beantwoord: geen uitkomst");
  // Verborgen vragen tellen niet mee, maar hun antwoord blijft staan.
  u=A({q1:"nee",q2:"weet_niet",q3:"ja",q4:"nee"});ok(u.key==="meuble","verborgen antwoorden (q2, q3) beïnvloeden de uitkomst niet");
  ok(t.hulpWerk["a.q2"]==="weet_niet","verborgen antwoord blijft in de toestand");
  ok(!t.hulpHtml("a").includes('name="hulp-a-q2"'),"verborgen vraag staat niet in de DOM");
  // Doorgifte alleen op klik.
  A({q1:"ja",q2:"ja",q3:"ja"});t.renderAll();
  ok(t.state.context.soort===""&&t.state.context.activiteit==="","antwoorden vullen niets in zonder klik");
  const html1=t.hulpUitkomstHtml("a");
  has(html1,"Gebruik dit: Chambre d’hôtes","knop Gebruik dit met de waarde");hasNot(html1,"Neem over","geen Neem over meer");has(html1,"Wis mijn antwoorden","knop Wis aanwezig");has(html1,"Door gebruiker bevestigd","statuslabel als tekst");
  hasNot(html1,"wijkt af","geen afwijkmelding bij leeg veld");
  t.hulpKies("a");t.renderAll();
  ok(t.state.context.soort==="cdh"&&t.state.context.activiteit==="cdh","na Gebruik dit: soort cdh, activiteit cdh");
  ok(t.statusVan("context.soort")==="bevestigd","status bevestigd na doorgifte");
  has(t.hulpUitkomstHtml("a"),"Het veld staat al zo","bij gelijk veld: geen knop, wel die melding");hasNot(t.hulpUitkomstHtml("a"),"data-hulp-act=\"gebruik\"","bij gelijk veld geen knop");
  // Afwijkend veld wordt niet overschreven.
  t.applyInput("context","soort","own_home");t.renderAll();
  const hw=t.hulpUitkomstHtml("a");
  has(hw,"Gebruik dit: Chambre d’hôtes","afwijkend veld: knop met de waarde van het antwoord");hasNot(hw,"wijkt af","geen afwijkmelding meer (het veld zelf staat erboven)");ok(t.state.context.soort==="own_home","veld niet overschreven");
  // Onzeker antwoord geeft status aanname.
  A({q1:"nee",q4:"ja"});t.hulpKies("a");ok(t.state.context.soort==="own_home"&&t.statusVan("context.soort")==="aanname","own_home via hulp: Aanname");
  // Wis wist alleen de antwoorden.
  t.hulpWis("a");ok(Object.keys(t.hulpWerk).filter(k=>k.startsWith("a.")).length===0&&t.state.context.soort==="own_home","Wis mijn antwoorden laat het veld staan");
  // Accessibility van de markup.
  A({q1:"ja"});const m=t.hulpHtml("a");
  has(m,"<details","native details");has(m,"<fieldset","fieldset per vraag");has(m,"<legend>","legend per vraag");has(m,'type="radio"',"native radio");has(m,'aria-describedby="hulp-a-q1-uitleg"',"uitleg gekoppeld aan fieldset");
  has(m,"Waarom:","waarom");has(m,"Zo controleer je dit:","hoe controleren");has(m,"Bron:","bron per vraag");has(m,"gelezen 5 december 2026","bron met datum");
  ok(/name="hulp-a-q1" value="ja"[^>]*checked/.test(m),"gekozen antwoord is checked");
  ok(!/<details[^>]*\sopen/.test(m),"standaard dichtgeklapt (begeleiding is optioneel)");
  has(m,"Buiten de rekenmotor","lijst buiten de rekenmotor");
  const m3=(A({q1:"ja",q2:"ja"}),t.hulpHtml("a"));has(m3,"5 kamers","drempel via token in de vraag");has(m3,"15 gasten","drempel via token in de vraag (personen)");
}

// 6. Keuzehulp B.
{
  const {t,el}=boot();
  ok(t.hulpHtml("b")===""&&t.hulpUitkomstHtml("b")==="","B is verborgen zolang het type geen meublé is");
  t.applyInput("context","soort","cdh");ok(t.hulpHtml("b")==="","B ook verborgen bij chambre d'hôtes (niet geclassificeerd)");
  t.applyInput("context","soort","meuble");ok(t.hulpHtml("b").includes("<details"),"B zichtbaar bij meublé");
  const B=(o)=>{W0(t);antwoord(t,"b",o);return t.hulpUitkomst("b");};
  // De vraag of het classement nog geldig is, is alleen zichtbaar als het veld op geclassificeerd staat; het veld zelf is de invoer (geen eigen eerste vraag).
  ok(t.hulpUitkomst("b")===null&&!t.hulpHtml("b").includes('name="hulp-b-q1"'),"zonder besluit in het veld: geen vraag en geen uitkomst");
  t.applyInput("context","classificatie","geclassificeerd");
  ok(t.hulpHtml("b").includes('name="hulp-b-q1" value="geldig"'),"veld geclassificeerd: geldigheidsvraag zichtbaar");
  ok(t.hulpUitkomst("b")===null,"geldigheid nog niet beantwoord: geen uitkomst");
  let u=B({q1:"geldig"});ok(u.key==="geclassificeerd"&&u.doorgifte[0].waarde==="geclassificeerd"&&u.status==="bevestigd","besluit en geldig: geclassificeerd");
  u=B({q1:"verlopen"});ok(u.key==="verlopen"&&u.doorgifte[0].waarde==="geen"&&u.status==="aanname","verlopen: rekent als niet geclassificeerd, aanname");
  u=B({q1:"weet_niet"});ok(u.key==="onbekend"&&u.doorgifte.length===0,"besluit maar geldigheid onbekend: geen voorstel");
  ok(t.hulpHtml("b").includes("Procedure")&&t.hulpHtml("b").includes("Kosten")&&t.hulpHtml("b").includes("Voor- en nadelen"),"procedure, kosten en voor- en nadelen als uitleg");
  has(t.hulpHtml("b"),"De tool toont geen bedrag","kosten: geen bedrag");
  hasNot(t.hulpHtml("b").toLowerCase(),"dus classeren","geen classeeradvies");
  // De waarde in het veld krijgt uitleg (stand), geen tweede invoer: voorgenomen en nog niet besloten tonen de vergelijking.
  W0(t);
  t.applyInput("context","classificatie","voorgenomen");
  ok(t.hulpUitkomst("b")===null&&t.hulpHtml("b").includes("Voorgenomen: telt niet mee in de berekening")&&t.hulpHtml("b").includes("<table>"),"veld voorgenomen: uitleg met vergelijking, zonder vraag");
  ok(t.statusVan("context.classificatie")==="voorgenomen"&&t.state.context.activiteit==="meuble_non","veld voorgenomen: status Voorgenomen, rekent als niet geclassificeerd");
  t.applyInput("context","classificatie","nog_niet");
  ok(t.hulpHtml("b").includes("Nog niet besloten: geen definitieve uitkomst")&&t.statusVan("context.classificatie")==="onbekend","veld nog niet besloten: Nog onbekend, uitleg met vergelijking");
  // Gebruik dit bij verlopen: het veld wordt geen, status Aanname.
  t.applyInput("context","classificatie","geclassificeerd");
  B({q1:"verlopen"});t.hulpKies("b");
  ok(t.state.context.classificatie==="geen"&&t.state.context.activiteit==="meuble_non"&&t.statusVan("context.classificatie")==="aanname","Gebruik dit bij verlopen: geen, activiteit meuble_non, Aanname");
  t.applyInput("context","classificatie","geclassificeerd");
  B({q1:"geldig"});t.hulpKies("b");
  ok(t.state.context.activiteit==="meuble_classe"&&t.statusVan("context.classificatie")==="bevestigd","Gebruik dit bij geldig: meuble_classe, bevestigd");
  // Antwoorden zonder klik veranderen niets.
  const b=boot();volledig(b.t,"meuble","geclassificeerd");antwoord(b.t,"b",{q1:"verlopen"});b.t.renderAll();
  ok(b.t.state.context.classificatie==="geclassificeerd"&&b.t.state.context.activiteit==="meuble_classe","antwoorden zonder klik wijzigen de berekening niet");
  near(b.t.taxCompute().chosenBase,7300,"berekening blijft op geclassificeerd");
}

// 7. Schema 3 en migratie van schema 2 en 1: rekenuitkomsten blijven identiek.
{
  const prof=act=>({schema:2,journey:"start",
    context:{residentie:"fr",sociaal:"fr",activiteit:act,start:"2024-12",adres:"test",confirmedAddress:"test",commune:"test",insee:"12345",dep:"12",groep8:"no"},
    project:{confirmed:"yes",eigenGebruik:0,unitCount:1},financials:{confirmed:"yes",opexEnergie:1000,opexVerz:0},
    tax:{omzetBron:"mid",regime:"micro",omzetVorig:10000,householdScope:"yes",socialMode:"patrimoine",startjaar:"nee",btwBasis:"excl",depPct:0},
    marketing:{confirmed:"yes",avgPrice:100,occMid:40,occLow:20,occHigh:60,shareAirbnb:100,shareBooking:0,shareDirect:0,feeAirbnb:10,blockDays:0}});
  const verwachtSoort={meuble_classe:["meuble","geclassificeerd",7300,1357.8],meuble_non:["meuble","geen",10220,1900.92],cdh:["cdh","",null,null],own_home:["own_home","",null,null]};
  for(const [act,[soort,klas,basis,soc]] of Object.entries(verwachtSoort)){
    const {t,store}=boot(prof(act));
    ok(t.state.context.activiteit===act,"migratie laat de activiteit ongewijzigd: "+act);
    ok(t.state.context.soort===soort&&t.state.context.classificatie===klas,"migratie: soort en classificatie voor "+act);
    ok(t.statusVan("context.soort")==="bevestigd"&&(klas===""?t.statusVan("context.classificatie")==="onbekend":t.statusVan("context.classificatie")==="aanname"),"migratie: classificatie is een aanname voor "+act);
    ok(t.hasTab1(),"Stap 1 en 2 blijft afgerond na migratie");
    // Identiek aan een vers geladen profiel met dezelfde activiteit, direct in de state gezet.
    const r=boot();Object.assign(r.t.state.context,prof(act).context);["project","financials","tax","marketing"].forEach(k=>Object.assign(r.t.state[k],prof(act)[k]));
    ok(JSON.stringify(t.taxCompute())===JSON.stringify(r.t.taxCompute())&&JSON.stringify(t.socialCompute())===JSON.stringify(r.t.socialCompute())&&JSON.stringify(t.fiscalGate())===JSON.stringify(r.t.fiscalGate()),"identieke belasting, sociaal en poort na migratie: "+act);
    if(basis!==null){near(t.taxCompute().chosenBase,basis,"micro-basis "+act);near(t.socialCompute().amount,soc,"sociale lasten "+act);}
    ok(t.fiscalGate().ok,"poort blijft open voor "+act);
    has(t.state.financials.opexStatus.opexEnergie,"ingevuld","kostenpost met waarde: ingevuld");ok(t.state.financials.opexStatus.opexVerz==="onbekend"&&t.state.financials.opexStatus.opexOverig==="onbekend","kostenpost 0: onbekend (0 was ambigu)");
    ok(t.statusVan("tax.depPct")==="onbekend"&&Object.hasOwn(t.state.hulp.status,"tax.depPct"),"afschrijving 0: status onbekend");
    ok(t.hasTab3(),"hasTab3 negeert de nieuwe kostenkeuzes");
    ok(JSON.parse(store.gitekompas_v1).schema===4,"opgeslagen schemaversie 4 na migratie");
  }
  const m=boot(prof("meuble_classe"));
  has(m.el("storeNotice").innerHTML,"Er zijn keuzehulpen toegevoegd; controleer classificatie en kostenposten","lichte melding bij schema 2");
  hasNot(m.el("storeNotice").innerHTML,"Je eerdere gegevens zijn geladen; bevestig ze opnieuw","niet de V1-melding bij schema 2");
  ok(m.el("storeNotice").hidden===false,"melding zichtbaar");
  const again=boot(m.store.gitekompas_v1);ok(again.el("storeNotice").hidden===true,"melding komt eenmalig");
  ok(again.t.state.context.classificatie==="geclassificeerd"&&again.t.statusVan("context.classificatie")==="aanname","na herladen blijven soort, classificatie en status staan");
  // Schema 1 (zonder schemaveld).
  const v1=prof("meuble_non");delete v1.schema;
  const o=boot(v1);has(o.el("storeNotice").innerHTML,"Je eerdere gegevens zijn geladen; bevestig ze opnieuw","V1-melding blijft");
  ok(o.t.state.context.soort==="meuble"&&o.t.state.context.classificatie==="geen"&&o.t.state.context.activiteit==="meuble_non","V1 wordt ook gemigreerd");
  // Nieuw schema 3 zonder hulp-sleutel is toegestaan; leeg opslaan zonder state.
  const leeg=boot();ok(leeg.t.state.context.soort===""&&leeg.t.state.hulp.modus==="auto"&&Object.keys(leeg.t.hulpWerk).length===0,"schone start: lege hulp, modus auto");
}

// 8. load(): whitelist voor de hulp.
{
  const basis=(extra)=>({schema:3,context:{residentie:"fr",sociaal:"fr",activiteit:"meuble_classe",soort:"meuble",classificatie:"geclassificeerd",start:"2024-12"},project:{},financials:{},tax:{},marketing:{},...extra});
  const x='<img src=x onerror=alert(1)>';
  const raw=JSON.stringify(basis({hulp:{antw:{"zfrr.z1":"ja","zfrr.z9":"ja","zz.q1":"ja","afschr.q1":x,"zfrr.z2":5,"afschr.q2":"nee","__proto__x":1,"zfrr.z3":"maybe","a.q1":"ja","b.q1":"aangevraagd"},status:{"context.soort":"aanname","context.classificatie":"feit","tax.omzet":"bevestigd","context.sociaal":x,"tax.regime":"nvt"},notitie:{"context.soort":"kort","tax.omzet":"onbekend pad","context.sociaal":"z".repeat(301)},modus:"gevaar"}})).replace('"__proto__x"','"__proto__"');
  const {t}=boot(raw);
  const a=t.state.hulp;
  ok(a.antw["zfrr.z1"]==="ja"&&a.antw["afschr.q2"]==="nee","geldige antwoorden van de controlelijsten geladen");
  ok(!("zfrr.z9" in a.antw)&&!("zz.q1" in a.antw)&&!("afschr.q1" in a.antw)&&!("zfrr.z2" in a.antw)&&!("zfrr.z3" in a.antw),"onbekende vraag, onbekende hulp en ongeldige waarden genegeerd");
  ok(Object.keys(a.antw).length===2,"precies twee antwoorden over");
  ok(!("a.q1" in a.antw)&&!("b.q1" in a.antw)&&Object.keys(t.hulpWerk).length===0,"antwoorden van keuzehulpen bij één veld worden niet meer geladen (alleen verwerkt in een notitie)");
  ok(a.status["context.soort"]==="aanname"&&a.status["tax.regime"]==="nvt","geldige status geladen");
  ok(a.status["context.classificatie"]===undefined,"status feit komt niet uit opgeslagen gegevens");
  ok(a.status["tax.omzet"]===undefined&&a.status["context.sociaal"]===undefined,"status op onbekend veld en onbekende statuscode genegeerd");
  ok(a.notitie["context.soort"]==="kort"&&a.notitie["tax.omzet"]===undefined&&a.notitie["context.sociaal"]===undefined,"notitie: alleen bekende velden en maximaal 300 tekens");
  ok(a.modus==="auto","ongeldige modus genegeerd");
  ok(({}).gepollueerd===undefined&&Object.getPrototypeOf(a.antw)===Object.prototype,"geen prototype-vervuiling");
  // Soort en afgeleide activiteit blijven consistent, ook bij een tegenstrijdige opgeslagen toestand.
  const c=boot(basis({context:{residentie:"fr",sociaal:"fr",activiteit:"meuble_classe",soort:"cdh",classificatie:"geclassificeerd",start:"2024-12"}}));
  ok(c.t.state.context.activiteit==="cdh","tegenstrijdige activiteit wordt uit soort afgeleid");
  const d=boot(basis({context:{residentie:"fr",sociaal:"fr",activiteit:"meuble_classe",soort:"meuble",classificatie:"voorgenomen",start:"2024-12"}}));
  ok(d.t.state.context.activiteit==="meuble_non","opgeslagen voorgenomen levert nooit meuble_classe");
  const e=boot(basis({context:{residentie:"fr",sociaal:"fr",activiteit:x,soort:x,classificatie:x,start:"2024-12"},hulp:"tekst"}));
  ok(e.t.state.context.soort===""&&e.t.state.context.classificatie===""&&e.t.state.context.activiteit==="","ongeldige soort en classificatie genegeerd");
  // Nieuwe kostenkeuzes en bronvelden.
  const f=boot(basis({financials:{opexStatus:{opexEnergie:"nul",opexCFE:"evil",onbekend:"nul",opexVerz:"ingevuld"},opexBasis:{opexSchoon:"per_eenheid",opexAdmin:x}},marketing:{prijsBron:"eigen_historie",bezettingBron:"zomaar"}}));
  ok(f.t.state.financials.opexStatus.opexEnergie==="nul"&&f.t.state.financials.opexStatus.opexVerz==="ingevuld"&&f.t.state.financials.opexStatus.opexCFE===undefined&&!("onbekend" in f.t.state.financials.opexStatus),"opexStatus: alleen bekende sleutels en waarden");
  ok(f.t.state.financials.opexBasis.opexSchoon==="per_eenheid"&&f.t.state.financials.opexBasis.opexAdmin===undefined,"opexBasis gevalideerd");
  ok(f.t.state.marketing.prijsBron==="eigen_historie"&&f.t.state.marketing.bezettingBron==="","prijsBron en bezettingBron via enum");
  // Rendering van opgeslagen onzin blijft veilig.
  const g=boot(raw);g.t.renderAll();for(const id of ["contextCard","hulp-a","hulp-a-uitkomst","hulp-b","hulp-b-uitkomst","reportKV"])ok(!/<img|<script/.test(id==="reportKV"?sec(g.el("report").innerHTML,"reportKV"):g.el(id).innerHTML),"geen ruwe html in "+id);
}

// 9. Weergave verandert de toestand niet, en de hulp werkt zonder invloed op bestaande schermen.
{
  const {t,el}=boot();volledig(t,"meuble","voorgenomen");antwoord(t,"b",{q1:"aangevraagd"});antwoord(t,"a",{q1:"nee",q4:"nee"});
  const voor=JSON.stringify(t.state);t.renderAll();t.renderAll();
  ok(JSON.stringify(t.state)===voor,"renderAll wijzigt de toestand niet (runAs lekt niet)");
  ok(el("classificatieBlok").style.display==="block","classificatie-veld zichtbaar bij meublé");
  ok(el("soort").value==="meuble"&&el("classificatie").value==="voorgenomen","velden volgen de toestand");
  has(el("statusSoort").innerHTML,"Door gebruiker bevestigd","statuslabel naast het type");has(el("statusClassificatie").innerHTML,"Voorgenomen","statuslabel naast de classificatie");
  has(el("activiteitAfgeleid").textContent,"Meublé non classé","afgeleide activiteit leesbaar getoond");
  t.applyInput("context","soort","cdh");t.renderAll();ok(el("classificatieBlok").style.display==="none","classificatie-veld verborgen bij cdh");
  ok(el("hulp-b").innerHTML==="","hulp B leeg bij cdh");
}
}finally{globalThis.Date=RealDate}
console.log("GîteKompas V8: "+n+" controles geslaagd.");
