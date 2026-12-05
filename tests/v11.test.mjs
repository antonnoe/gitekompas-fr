// Regressietests V11 (WP5): controlelijsten ZFRR en btw (G), prijs- en bezettingsaannames onderbouwen (I), afschrijving en financiering (J).
// Draaien: node tests/v11.test.mjs (geen netwerk, geen afhankelijkheden). Verwachtingen zijn met de hand bepaald.
import fs from "node:fs";
const html=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
const config=fs.readFileSync(new URL("../peil-config.js",import.meta.url),"utf8");
const script=html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]));
const init='  load();\n  setTab("t1");\n  renderAll();';
if(!script.includes(init))throw Error("test hook missing");
const expose=script.replace(init,init+'\n  window.test={HULP_CALC,HULP,HULP_DREMPELS,STATUSVELDEN,ENUMS,state,renderAll,applyInput,taxCompute,socialCompute,fiscalGate,zfrrBlokkade,marketingCompute,cashflowCompute,breakEvenCompute,hulpUitkomst,hulpUitkomstHtml,hulpHtml,hulpNeemOver,hulpTekst,hulpWis,statusVan,statusBadge,bronRegelHtml,GK};');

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
const has=(s,x,m)=>ok(String(s).includes(x),m+" (mist: "+x+")");
const hasNot=(s,x,m)=>ok(!String(s).includes(x),m+" (staat er toch in: "+x+")");
const strip=s=>String(s).replace(/<[^>]*>/g,"").replace(/&amp;/g,"&").replace(/&#39;|&#x27;|&#039;/g,"'");
const codes=t=>t.fiscalGate().reasons.map(r=>r.code);
const antwoord=(t,id,o)=>{t.state.hulp.antw={};Object.entries(o).forEach(([q,v])=>{t.state.hulp.antw[id+"."+q]=v;});return t.hulpUitkomst(id);};
const dg=u=>u.doorgifte.map(d=>d.pad+"="+d.waarde).join(",");
const Z=["z1","z2","z3","z4","z5","z6","z7"];
const zAlles=(v,d1="ja")=>Object.assign(Object.fromEntries(Z.map(q=>[q,v])),{d1});

// Volledig bevestigd profiel (klok 2026): 365 dagen x 40% = 146 nachten x 100 = 14.600 omzet, kanaalkosten 10%, kosten 1.000. Startmaand 2024-12 (binnen het ZFRR-tijdvak).
const volledig=(t,o={})=>{
  const {soort="meuble",klas="geclassificeerd",regime="reel",start="2024-12"}=o;
  t.applyInput("context","soort",soort);if(soort==="meuble")t.applyInput("context","classificatie",klas);
  Object.assign(t.state.context,{residentie:"fr",sociaal:"fr",start,adres:"test",confirmedAddress:"test",commune:"test",insee:"12345"});
  Object.assign(t.state.project,{confirmed:"yes",eigenGebruik:0,unitCount:1});
  Object.assign(t.state.financials,{confirmed:"yes",opexEnergie:1000});
  Object.assign(t.state.marketing,{confirmed:"yes",avgPrice:100,occMid:40,occLow:20,occHigh:60,shareAirbnb:100,shareBooking:0,shareDirect:0,feeAirbnb:10,blockDays:0});
  Object.assign(t.state.tax,{omzetBron:"mid",regime,omzetVorig:10000,householdScope:"yes",socialMode:"patrimoine",startjaar:"nee",btwBasis:"excl"});
};

try{
zetJaar(2026);

// 1. Structuur: vijf nieuwe hulpen, mounts, geen tweede mechanisme, drempels met bron en datum, geen cijfers die niet vast staan.
{
  const {t}=boot();
  const nieuw=["zfrr","btw","prijs","bezetting","afschr"];
  ok(nieuw.every(id=>Object.hasOwn(t.HULP,id)),"hulp zfrr, btw, prijs, bezetting en afschr bestaan in hetzelfde HULP-register");
  ok(JSON.stringify(Object.keys(t.HULP_CALC).sort())==='["kostenOnvolledig","lmpCode","lmpStatus","microToegang","socialeModus"]',"HULP_CALC is niet uitgebreid (geen tweede mechanisme)");
  for(const id of nieuw){
    const h=t.HULP[id];
    ok(h.mount==="hulp-"+id&&ids.has(h.mount)&&ids.has(h.uitkomstMount),"mount-id's van "+id+" bestaan");
    ok(h.bron.length>=3&&h.bron.every(b=>b.t&&/^\d{4}-\d{2}-\d{2}$/.test(b.d)),"hulp "+id+": bronnen met datum");
    ok(!/<script/i.test(JSON.stringify(h)),"geen script in data");
  }
  ok(t.HULP.btw.poort&&t.HULP.btw.poort.code==="btwbasis"&&!t.HULP.zfrr.poort&&!t.HULP.prijs.poort,"alleen btw heeft een extra poortreden");
  // Controlelijst: per voorwaarde wat, waarom, hoe controleren en bron.
  for(const [id,q] of [["zfrr",Z.concat("d1")],["btw",["q1","q2","q3"]],["afschr",["q1","q2","q3"]]])for(const k of q){
    const v=t.HULP[id].vragen.find(x=>x.id===k);
    ok(v&&v.tekst&&v.waarom&&v.controle&&v.bron,"vraag "+id+"."+k+" heeft tekst, waarom, controle en bron");
  }
  // Drempels: alleen de waarden die VAST zijn (geen franchise voor diensten), met bron en datum.
  const d=t.HULP_DREMPELS;
  ok(d.btwFranchiseLogies.waarde===85000&&d.btwFranchiseLogiesLopend.waarde===93500&&d.btwParaNachten.waarde===30&&d.btwParaDiensten.waarde===3&&d.btwParaDienstenTotaal.waarde===4&&d.btwTarief.waarde===10&&d.zfrrWerknemers.waarde===11,"drempels voor ZFRR en btw uit de regelspecificatie");
  // De dienstenfranchise (37.500 en 41.250) staat sinds de btw-consolidatie als verifieerde tekstwaarde in HULP_DREMPELS (bron en datum, eigen audit), voor BTW_REGEL; de keuzehulp zelf noemt ze nog niet.
  ok(d.btwFranchiseDiensten.waarde===37500&&d.btwFranchiseDienstenLopend.waarde===41250,"dienstenfranchise als drempel met bron en datum");
  ok(/\{\{d\.btwFranchiseDiensten/.test(JSON.stringify(t.HULP))&&/eigen controle/.test(JSON.stringify(t.HULP)),"de keuzehulp noemt de dienstenfranchise via token, met vermelding dat het een eigen controle is en niet in Peil staat");
  // Teksten: geen vaste getallen in tekst (alleen tokens), geen lange streepjes, geen intern label, geen cijfers in I en J.
  const alle=(h)=>{const x=[h.titel,h.intro,...(h.buitenRekenmotor||[]),...(h.uitleg||[]).flatMap(u=>[u.kop,u.tekst])];h.vragen.forEach(q=>x.push(q.tekst,q.waarom,q.controle,...(q.opties||[]).map(o=>o.l)));Object.values(h.uitkomsten).forEach(u=>x.push(u.kop,u.tekst));return x.filter(Boolean);};
  for(const id of ["prijs","bezetting"]){
    alle(t.HULP[id]).forEach(x=>{ok(!/\d/.test(x.replace(/\{\{[dg]\.[A-Za-z0-9_.]+\}\}/g,"").replace(/Tab \d/g,"Tab")),"hulp "+id+": geen enkel cijfer in de tekst (geen prijzen of bezettingscijfers): "+x.slice(0,50));});
    ok(!/gemiddeld(e)? (prijs|bezetting) (in|van|is)|regio(naal|nale)? (gemiddelde|cijfer)/i.test(JSON.stringify(t.HULP[id].uitkomsten)),"hulp "+id+": geen marktgemiddelde in uitkomsten");
  }
  alle(t.HULP.afschr).forEach(x=>{
    const kaal=x.replace(/Tab \d/g,"Tab").replace(/art\. 39, 1 CGI/g,"").replace(/15 februari 2025/g,"");
    ok(!/\d/.test(kaal)&&!/%/.test(kaal),"hulp afschr: geen percentage, looptijd of ander cijfer: "+x.slice(0,50));
  });
  for(const id of nieuw)alle(t.HULP[id]).forEach(x=>{ok(!/—|–/.test(x),"hulp "+id+": geen lange streepjes");ok(!/ONVERIFIEERD/.test(x),"geen intern label in "+id);});
  // J: geen standaardpercentage, geen doorgifte naar depPct.
  ok(!JSON.stringify(t.HULP.afschr).includes("tax.depPct"),"afschr schrijft nooit naar depPct");
  ok(Object.values(t.HULP.afschr.uitkomsten).every(u=>u.doorgifte.length===0),"afschr heeft geen doorgifte");
  ok(!JSON.stringify(t.HULP.afschr).match(/standaard(waarde)? (is|van)|bijvoorbeeld \d/),"geen standaardwaarde genoemd");
  // De oude lange bevestigingsvragen zijn vervangen door korte labels die naar de controlelijst verwijzen.
  ok(!html.includes("Alle toepasselijke wettelijke ZFRR-voorwaarden bevestigd (waaronder"),"lange bevestigingsvraag is vervangen");
}

// 2. ZFRR: één nee, weet niet, alles ja; nooit gunstig; pas toegepast als de voorwaarden voldoende zijn vastgesteld.
{
  const {t}=boot();
  volledig(t);t.state.tax.zfrrOk="yes";
  const basis=JSON.stringify(t.taxCompute().zP);
  ok(t.zfrrBlokkade()==="voorwaarden"&&t.taxCompute().zP===0,"zonder bevestigde voorwaarden geen vrijstelling (bestaande regel)");
  let u=antwoord(t,"zfrr",zAlles("ja"));
  ok(u.key==="compleet"&&dg(u)==="tax.zfrrVoorwaarden=yes,tax.zfrrDiensten=yes","alle voorwaarden en diensten Ja: voorstel yes en yes");
  ok(t.state.tax.zfrrVoorwaarden==="unknown"&&t.zfrrBlokkade()==="voorwaarden"&&t.taxCompute().zP===0,"antwoorden zonder klik passen niets toe");
  t.hulpNeemOver("zfrr");
  ok(t.state.tax.zfrrVoorwaarden==="yes"&&t.state.tax.zfrrConfirmedV2===true&&t.state.tax.zfrrDiensten==="yes","Neem over zet voorwaarden en diensten op yes en zfrrConfirmedV2");
  ok(t.zfrrBlokkade()===null&&t.taxCompute().zP>0,"nu is de vrijstelling toepasbaar (alle voorwaarden vastgesteld)");
  ok(t.state.hulp.status["tax.zfrrVoorwaarden"]==="bevestigd"&&t.statusVan("tax.zfrrDiensten")==="bevestigd","statuslabels Door gebruiker bevestigd");
  has(strip(t.hulpUitkomstHtml("zfrr")),"Wat de tool nu toepast: de vrijstelling volgens","widget toont dat de vrijstelling wordt toegepast");
  // Eén Nee op een willekeurige voorwaarde zet ZFRR uit.
  for(const q of Z){
    const a=zAlles("ja");a[q]="nee";u=antwoord(t,"zfrr",a);
    ok(u.key==="voorw_nee"&&dg(u)==="tax.zfrrVoorwaarden=no","één Nee bij "+q+": voorwaarden no");
    t.hulpNeemOver("zfrr");ok(t.state.tax.zfrrVoorwaarden==="no"&&t.zfrrBlokkade()==="voorwaarden"&&t.taxCompute().zP===0,"na Neem over bij Nee in "+q+": geen vrijstelling");
    t.applyInput("tax","zfrrVoorwaarden","yes");ok(t.zfrrBlokkade()===null,"handmatig herstel voor de volgende ronde");
  }
  // Weet ik niet is nooit gunstig.
  for(const q of Z){
    const a=zAlles("ja");a[q]="weet_niet";u=antwoord(t,"zfrr",a);
    ok(u.key==="voorw_open"&&u.status==="onbekend"&&dg(u)==="tax.zfrrVoorwaarden=unknown","Weet ik niet bij "+q+": voorwaarden onbekend");
    t.hulpNeemOver("zfrr");ok(t.state.tax.zfrrVoorwaarden==="unknown"&&t.state.tax.zfrrConfirmedV2===false&&t.taxCompute().zP===0&&t.statusVan("tax.zfrrVoorwaarden")==="onbekend","na Neem over bij Weet ik niet in "+q+": geen vrijstelling, status Nog onbekend");
    t.applyInput("tax","zfrrVoorwaarden","yes");
  }
  // Nee gaat voor Weet ik niet.
  const mix=zAlles("ja");mix.z1="weet_niet";mix.z2="nee";ok(antwoord(t,"zfrr",mix).key==="voorw_nee","Nee gaat voor Weet ik niet");
  // Diensten: nee of weet niet geeft nooit een vrijstelling en nooit een gunstige waarde.
  t.applyInput("tax","zfrrDiensten","yes");t.applyInput("tax","zfrrVoorwaarden","yes");
  u=antwoord(t,"zfrr",zAlles("ja","nee"));ok(u.key==="diensten_nee"&&dg(u)==="tax.zfrrVoorwaarden=yes,tax.zfrrDiensten=no","alle voorwaarden Ja maar geen diensten: diensten no");
  t.hulpNeemOver("zfrr");ok(t.state.tax.zfrrDiensten==="no"&&t.zfrrBlokkade()==="diensten"&&t.taxCompute().zP===0,"zonder diensten geen vrijstelling");
  t.applyInput("tax","zfrrDiensten","yes");
  u=antwoord(t,"zfrr",zAlles("ja","weet_niet"));ok(u.key==="diensten_open"&&u.status==="onbekend","diensten Weet ik niet: Nog onbekend");
  t.hulpNeemOver("zfrr");ok(t.state.tax.zfrrDiensten==="no"&&t.statusVan("tax.zfrrDiensten")==="onbekend"&&t.taxCompute().zP===0,"diensten Weet ik niet: veld no met status Nog onbekend, geen vrijstelling");
  // Alleen diensten beantwoord: geen uitspraak over de voorwaarden.
  u=antwoord(t,"zfrr",{d1:"nee"});ok(u.key==="diensten_los"&&dg(u)==="tax.zfrrDiensten=no","alleen diensten Nee: raakt de voorwaarden niet");
  u=antwoord(t,"zfrr",Object.assign(zAlles("ja"),{d1:undefined}));ok(u.key==="open"&&u.doorgifte.length===0,"nog niet alles beantwoord: geen uitkomst en geen doorgifte");
  u=antwoord(t,"zfrr",{});ok(u===null,"zonder antwoorden geen uitkomst");
  // De zone blijft een eigen bevestiging van de gebruiker: de hulp zet zfrrOk nooit.
  const b=boot().t;volledig(b);antwoord(b,"zfrr",zAlles("ja"));b.hulpNeemOver("zfrr");
  ok(b.state.tax.zfrrOk==="no"&&b.zfrrBlokkade()==="zone"&&b.taxCompute().zP===0,"zonder eigen bevestiging van de zone (simulator) nooit een vrijstelling");
  has(strip(b.hulpUitkomstHtml("zfrr")),"ZFRR bevestigd via officiële simulator","uitkomst wijst naar de zonecheck");
  // Bronnen en teksten zichtbaar.
  const h=strip(b.hulpHtml("zfrr"));
  has(h,"Waarom:","waarom bij de voorwaarde");has(h,"Zo controleer je dit:","hoe controleren bij de voorwaarde");has(h,"Bron: BOI-BIC-CHAMP-80-10-75-20","bron bij de voorwaarde");
  has(h,"gelezen 4 december 2026","bronnen met datum onderaan");has(h,"minder dan 11 werknemers","drempel via token");
  ok(b.hulpHtml("zfrr").includes("<fieldset")&&b.hulpHtml("zfrr").includes("<legend>"),"fieldset en legend per voorwaarde");
  ok(b.hulpHtml("zfrr").startsWith('<details class="help hulp"')&&!b.hulpHtml("zfrr").includes(" open"),"de lijst is inklapbaar en staat standaard dicht");
}

// 3. Btw: prijsbasis, poort, tekst zonder niet-verifieerbare getallen.
{
  const {t}=boot();volledig(t);
  ok(t.fiscalGate().ok,"basisprofiel is vastgesteld: "+JSON.stringify(t.fiscalGate().reasons));
  let u=antwoord(t,"btw",{q1:"weet_niet"});
  ok(u.key==="basis_onbekend"&&u.status==="onbekend"&&u.doorgifte.length===0,"Weet ik niet: geen voorstel");
  ok(codes(t).includes("btwbasis")&&!t.fiscalGate().ok,"Weet ik niet blokkeert de fiscale bedragen (Niet vastgesteld)");
  ok(!t.taxCompute().gate.ok,"taxCompute meldt de poort");
  t.hulpWis("btw");ok(t.fiscalGate().ok,"antwoord wissen heft de blokkade op");
  u=antwoord(t,"btw",{q1:"incl"});ok(u.key==="basis_incl"&&dg(u)==="tax.btwBasis=incl","incl: voorstel btwBasis incl");
  ok(!codes(t).includes("btw")&&t.fiscalGate().ok,"antwoord alleen verandert de poort niet (geen klik, veld nog excl)");
  t.hulpNeemOver("btw");ok(t.state.tax.btwBasis==="incl"&&codes(t).includes("btw")&&!t.fiscalGate().ok,"Neem over zet incl: bestaande poort blokkeert");
  has(strip(t.hulpUitkomstHtml("btw")),"fiscale bedragen blijven geblokkeerd","uitkomst legt het uit");
  u=antwoord(t,"btw",{q1:"excl"});ok(u.key==="basis_excl"&&dg(u)==="tax.btwBasis=excl","excl: voorstel excl");
  t.hulpNeemOver("btw");ok(t.state.tax.btwBasis==="excl"&&t.fiscalGate().ok&&t.statusVan("tax.btwBasis")==="bevestigd","excl overnemen heft de blokkade op, status bevestigd");
  u=antwoord(t,"btw",{q1:"excl",q2:"ja",q3:"ja"});ok(u.key==="para"&&u.status==="aanname","para-hôtellerie: signaal als Aanname");
  ok(t.fiscalGate().ok,"para-signaal blokkeert niets: de tool rekent geen btw");
  u=antwoord(t,"btw",{q1:"excl",q2:"ja",q3:"nee"});ok(u.key==="para_nee","een Nee: niet voldaan");
  u=antwoord(t,"btw",{q1:"excl",q2:"weet_niet",q3:"ja"});ok(u.key==="para_open"&&u.status==="onbekend","Weet ik niet: nooit uitgaan van geen btw-plicht");
  has(strip(t.hulpUitkomstHtml("btw")),"gaat de tool niet uit van geen btw-plicht","tekst zegt het ook");
  u=antwoord(t,"btw",{q1:"excl",q2:"nee",q3:"weet_niet"});ok(u.key==="para_nee","Nee gaat voor Weet ik niet");
  ok(antwoord(t,"btw",{q1:"excl"}).key==="basis_excl","vragen over para-hôtellerie zijn optioneel");
  antwoord(t,"btw",{q1:"incl"});ok(!t.hulpHtml("btw").includes('name="hulp-btw-q2"'),"para-vragen verborgen bij incl");
  // Tekst: franchise en para-hôtellerie als uitleg, alleen getallen via tokens, geen dienstenfranchise.
  const h=strip(t.hulpHtml("btw"));
  has(h,"85.000 euro","franchise logies via token");has(h,"93.500 euro","lopend jaar via token");has(h,"maximumduur van 30 nachten","duur via token");has(h,"minstens 3 van de 4 diensten","diensten via token");has(h,"10 procent","tarief via token");
  has(h,"37.500 euro","dienstenfranchise via token, gelijk aan de btw-regel");has(h,"41.250 euro","dienstenfranchise lopend via token");
  has(h,"eigen controle","de tool vermeldt dat de dienstengrenzen een eigen controle zijn en nog niet in Peil staan");
  has(h,"BOI-TVA-CHAMP-10-10-50-20","bron bij para-hôtellerie");has(h,"Service-Public F17452","bron bij franchise");
  const kaal=JSON.stringify(t.HULP.btw.vragen.concat(t.HULP.btw.uitleg||[]).map(x=>x.tekst+(x.waarom||"")+(x.controle||""))).replace(/art\. 293 B CGI/g,"");
  ok(!/\d{2}/.test(kaal.replace(/\{\{[dg]\.[A-Za-z0-9_.]+\}\}/g,"")),"geen vast getal in btw-teksten buiten tokens: "+kaal.replace(/\{\{[dg]\.[A-Za-z0-9_.]+\}\}/g,"").match(/.{20}\d{2}.{10}/));
  // Het bestaande gedrag (btw-regel in het rapport en Tab 4) blijft.
  const r=boot();volledig(r.t);r.t.renderAll();has(r.el("btwBox").innerHTML,"BOI-TVA-CHAMP-10-10-50-20","bestaande btw-regel in Tab 4");
}

// 4. Prijs- en bezettingsbron: statuslabels, geen cijfers, notitie veilig, bevestiging blijft staan.
{
  const {t,el}=boot();volledig(t);
  ok(t.statusVan("marketing.prijsBron")==="onbekend"&&t.statusVan("marketing.bezettingBron")==="onbekend","niet gekozen: Nog onbekend");
  t.renderAll();has(el("statusPrijsBron").innerHTML,"Nog onbekend","statuslabel naast de prijsbron");has(el("mktResult").innerHTML,"Bron van de prijsaanname","bron in Tab 5");has(el("mktResult").innerHTML,"Nog onbekend","Nog onbekend in Tab 5");
  for(const [bron,st] of [["eigen_historie","bevestigd"],["vergelijking","bevestigd"],["platform","bevestigd"],["aanname","aanname"]]){
    t.applyInput("marketing","prijsBron",bron);t.applyInput("marketing","bezettingBron",bron);
    ok(t.statusVan("marketing.prijsBron")===st&&t.statusVan("marketing.bezettingBron")===st,"bron "+bron+" geeft status "+st);
  }
  t.applyInput("marketing","prijsBron","");ok(t.statusVan("marketing.prijsBron")==="onbekend","terug naar leeg: Nog onbekend");
  ok(t.state.marketing.confirmed==="yes","de bron kiezen reset de bevestiging van Tab 5 niet");
  t.applyInput("marketing","avgPrice",110);ok(t.state.marketing.confirmed==="no","een prijs wijzigen reset de bevestiging wel (bestaand gedrag)");
  t.state.marketing.confirmed="yes";
  // Hulp: antwoord zonder klik verandert niets; Neem over zet bron en status.
  for(const [id,veld,pad] of [["prijs","prijsBron","marketing.prijsBron"],["bezetting","bezettingBron","marketing.bezettingBron"]]){
    t.applyInput("marketing",veld,"");
    let u=antwoord(t,id,{q1:"vergelijking"});ok(u.key==="vergelijking"&&dg(u)===pad+"=vergelijking"&&t.state.marketing[veld]==="","hulp "+id+": voorstel zonder klik laat het veld leeg");
    t.hulpNeemOver(id);ok(t.state.marketing[veld]==="vergelijking"&&t.statusVan(pad)==="bevestigd","hulp "+id+": Neem over zet de bron");
    u=antwoord(t,id,{q1:"aanname"});t.hulpNeemOver(id);ok(t.state.marketing[veld]==="aanname"&&t.statusVan(pad)==="aanname","hulp "+id+": aanname krijgt het label Aanname");
    u=antwoord(t,id,{q1:"onbekend"});ok(u.key==="onbekend"&&u.status==="onbekend"&&u.doorgifte.length===0,"hulp "+id+": Nog onbekend geeft geen doorgifte");
    has(strip(t.hulpUitkomstHtml(id)),"noemt geen","hulp "+id+": zegt dat er geen cijfer wordt genoemd");
    t.applyInput("marketing",veld,"");
  }
  // Methode en uitleg aanwezig, inklapbaar.
  const hp=strip(t.hulpHtml("prijs")),hb=strip(t.hulpHtml("bezetting"));
  for(const w of ["Hoog- en laagseizoen","Je eigen kalender","Vergelijkbare aanbieders","Kanalen en commissies","Schoonmaak"])has(hp,w,"prijsmethode: "+w);
  for(const w of ["Beschikbare nachten","Eigen gebruik","Minimale verblijfsduur","Drie scenario","Break-evenbezetting"])has(hb,w,"bezettingsmethode: "+w);
  ok(t.hulpHtml("prijs").startsWith('<details class="help hulp"')&&!t.hulpHtml("prijs").includes(" open"),"prijsuitleg inklapbaar en standaard dicht");
  // Notitie: geëscaped in Tab 5 en rapport.
  const x='<img src=x onerror=alert(1)>';
  t.state.hulp.notitie["marketing.prijsBron"]=x;t.state.marketing.prijsBron="eigen_historie";t.renderAll();
  hasNot(el("mktResult").innerHTML,"<img","notitie geëscaped in Tab 5");hasNot(el("reportMkt").innerHTML,"<img","notitie geëscaped in het rapport");has(el("reportMkt").innerHTML,"Bron van de prijsaanname","bron in het rapport");
  // Opslag: whitelist.
  const basis=(m,h)=>({schema:3,context:{residentie:"fr",sociaal:"fr",activiteit:"meuble_classe",soort:"meuble",classificatie:"geclassificeerd",start:"2024-12"},project:{},financials:{},tax:{},marketing:m,hulp:h});
  const g=boot(basis({prijsBron:"platform",bezettingBron:"zomaar"},{antw:{"prijs.q1":"platform","prijs.q9":"x","zfrr.z1":"ja","zfrr.z1b":"ja","btw.q1":x,"afschr.q1":"ja"},notitie:{"marketing.prijsBron":"x".repeat(301),"marketing.bezettingBron":"kort","tax.omzet":"nee"},status:{"tax.btwBasis":"bevestigd","tax.zfrrDiensten":"onbekend"}})).t;
  ok(g.state.marketing.prijsBron==="platform"&&g.state.marketing.bezettingBron==="","platform is geldig, onbekende bron wordt genegeerd");
  ok(g.state.hulp.antw["prijs.q1"]==="platform"&&g.state.hulp.antw["zfrr.z1"]==="ja"&&g.state.hulp.antw["afschr.q1"]==="ja","geldige antwoorden van de nieuwe hulpen geladen");
  ok(g.state.hulp.antw["prijs.q9"]===undefined&&g.state.hulp.antw["zfrr.z1b"]===undefined&&g.state.hulp.antw["btw.q1"]!==x,"ongeldige vraag en waarde genegeerd (V14: btw.q1 mag het startantwoord uit het ingevulde veld btwBasis zijn, nooit de ongeldige waarde)");
  ok(g.state.hulp.notitie["marketing.prijsBron"]===undefined&&g.state.hulp.notitie["marketing.bezettingBron"]==="kort"&&g.state.hulp.notitie["tax.omzet"]===undefined,"notitie: maximaal 300 tekens en alleen bekende velden");
  ok(g.state.hulp.status["tax.btwBasis"]==="bevestigd"&&g.state.hulp.status["tax.zfrrDiensten"]==="onbekend","status op de nieuwe statusvelden geladen");
}

// 5. Afschrijving en financiering: depPct blijft onbekend, nooit een standaardwaarde of suggestie.
{
  const {t,el}=boot();volledig(t);
  ok(Number(t.state.tax.depPct)===0&&t.statusVan("tax.depPct")==="","nieuwe gebruiker: depPct 0 zonder status");
  t.renderAll();has(el("statusDepPct").innerHTML,"Nog onbekend","niet ingevuld afschrijvingsveld toont Nog onbekend");
  let u=antwoord(t,"afschr",{q1:"ja",q2:"ja",q3:"ja"});
  ok(u.key==="compleet"&&u.doorgifte.length===0,"alles aanwezig: uitleg, geen doorgifte");
  has(strip(t.hulpUitkomstHtml("afschr")),"De tool kiest dat percentage niet","de tool kiest geen percentage");
  hasNot(t.hulpUitkomstHtml("afschr"),"data-hulp-act=\"neem\"","geen Neem over-knop");
  ok(Number(t.state.tax.depPct)===0,"depPct blijft 0");
  u=antwoord(t,"afschr",{q1:"ja",q2:"weet_niet",q3:"ja"});ok(u.key==="ontbreekt"&&u.status==="onbekend","een gegeven ontbreekt: Nog onbekend");
  has(strip(t.hulpUitkomstHtml("afschr")),"Nog onbekend: de tool rekent zonder afschrijving","widget toont de stand");
  ok(t.hulpNeemOver("afschr")===true&&Number(t.state.tax.depPct)===0&&t.statusVan("tax.depPct")==="","Neem over (leeg) verandert depPct niet");
  hasNot(strip(t.hulpHtml("afschr")),"%","geen percentage in de uitleg");
  for(const w of ["Investering","Afschrijving","Afschrijving bij LMNP","Rente en aflossing","Fiscale winst of cashflow"])has(strip(t.hulpHtml("afschr")),w,"uitleg: "+w);
  // Eigen invoer krijgt status bevestigd; de hulp noemt dan alleen de eigen waarde.
  t.applyInput("tax","depPct",2);t.renderAll();ok(t.statusVan("tax.depPct")==="bevestigd","eigen invoer: Door gebruiker bevestigd");
  has(strip(t.hulpUitkomstHtml("afschr")),"Door jou ingevuld","de widget noemt de eigen waarde als eigen invoer");
  // Migratie: depPct 0 uit een oud schema blijft onbekend.
  const m=boot({schema:2,context:{residentie:"fr",sociaal:"fr",activiteit:"meuble_classe",start:"2024-12"},project:{},financials:{},tax:{depPct:0},marketing:{}}).t;
  ok(m.statusVan("tax.depPct")==="onbekend","gemigreerde gebruiker: afschrijving onbekend");
}

// 6. Regressie: antwoorden en overnemen van bron, uitleg en afschrijvingsvragen veranderen geen bedrag; volledig bevestigde profielen blijven gelijk.
{
  const som=t=>JSON.stringify({tax:t.taxCompute(),soc:t.socialCompute(),mkt:t.marketingCompute(),cash:t.cashflowCompute?t.cashflowCompute():null,be:t.breakEvenCompute()});
  for(const [soort,klas,regime,res] of [["meuble","geclassificeerd","micro","fr"],["meuble","geen","reel","fr"],["cdh","","micro","fr"],["meuble","geclassificeerd","reel","non"],["own_home","","micro","fr"]]){
    const {t}=boot();volledig(t,{soort,klas,regime});t.state.context.residentie=res;
    const voor=som(t);
    ok(JSON.parse(voor).tax.gate.ok,"basisprofiel vastgesteld: "+[soort,klas,regime,res]);
    antwoord(t,"prijs",{q1:"aanname"});t.hulpNeemOver("prijs");antwoord(t,"bezetting",{q1:"eigen_historie"});t.hulpNeemOver("bezetting");
    t.state.hulp.notitie["marketing.prijsBron"]="eigen notitie";
    antwoord(t,"afschr",{q1:"nee",q2:"nee",q3:"ja"});antwoord(t,"btw",{q1:"excl",q2:"ja",q3:"ja"});t.hulpNeemOver("btw");
    ok(som(t)===voor,"bedragen identiek na bronnen, notitie, afschrijving- en btw-antwoorden: "+[soort,klas,regime,res]);
    // ZFRR met Nee verandert niets aan een profiel zonder ZFRR; met bevestigde voorwaarden en zone verandert de regel van de bestaande rekenmotor.
    antwoord(t,"zfrr",zAlles("ja","nee"));t.hulpNeemOver("zfrr");ok(JSON.parse(som(t)).tax.zP===0,"geen ZFRR zonder zone en diensten");
  }
  // Alle nieuwe velden overleven opslaan en laden.
  const a=boot();volledig(a.t);antwoord(a.t,"zfrr",zAlles("ja"));a.t.hulpNeemOver("zfrr");a.t.applyInput("marketing","prijsBron","aanname");a.t.state.hulp.notitie["marketing.prijsBron"]="kort";a.t.renderAll();
  const b=boot(a.store.gitekompas_v1).t;
  ok(b.state.tax.zfrrVoorwaarden==="yes"&&b.state.marketing.prijsBron==="aanname"&&b.state.hulp.notitie["marketing.prijsBron"]==="kort"&&b.statusVan("marketing.prijsBron")==="aanname","nieuwe velden en statussen blijven na herladen");
  // renderAll wijzigt de toestand niet.
  const c=boot().t;volledig(c);antwoord(c,"zfrr",zAlles("ja"));antwoord(c,"btw",{q1:"weet_niet"});const v0=JSON.stringify(c.state);c.renderAll();c.renderAll();ok(JSON.stringify(c.state)===v0,"renderAll wijzigt de toestand niet");
}
}finally{globalThis.Date=RealDate}
console.log("GîteKompas V11: "+n+" controles geslaagd.");
