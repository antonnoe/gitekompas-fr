// Controle van de waarden in peil-config.js tegen peil/waarden.json, de kopie van de waarden uit Peil (het parameterregister van Communities Abroad).
// peil/waarden.json wordt later door de Peil-agent bijgewerkt. Na een update draait deze test en laat zien welke constante in peil-config.js mee moet.
// Draaien: node tests/peil.test.mjs (geen netwerk, geen afhankelijkheden).
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const configCode = fs.readFileSync(path.join(here, "..", "peil-config.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(here, "..", "index.html"), "utf8");
const WAARDEN = JSON.parse(fs.readFileSync(path.join(here, "..", "peil", "waarden.json"), "utf8"));
const UITLEG_URL = "https://infofrankrijk.com/ons-manifest-hoe-wij-werken/";
const KAART_URL = "https://communitiesabroad.com/manifest/tool/gitekompas-fr";

function laad(code = configCode) {
  const ctx = {};
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(code, ctx, { filename: "peil-config.js" });
  if (!ctx.GK_CONFIG) throw new Error("GK_CONFIG niet beschikbaar: peil-config.js laadt niet.");
  return ctx.GK_CONFIG;
}
const C = laad();
const MND = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];
const nlDatum = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ""); return m ? `${Number(m[3])} ${MND[Number(m[2]) - 1]} ${m[1]}` : iso; };
const gelijk = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const fouten = [];
const fout = (m) => fouten.push(m);

// ---- Koppeling Peil-id en constante in peil-config.js
const KOPPELING = {
  "p.fr.micro.bic_verhuur": {
    constante: "MICRO (inkomsten 2026)",
    vergelijk: (w) => {
      const j = w && w.inkomsten_2026;
      const nc = j && j.meuble_tourisme_non_classe, cl = j && j.meuble_tourisme_classe_en_chambres_hotes;
      return [
        ["meublé non classé, abattement", C.MICRO.meuble_non.abatt, nc && nc.abattement],
        ["meublé non classé, plafond", C.MICRO.meuble_non.limit, nc && nc.plafond],
        ["meublé classé, abattement", C.MICRO.meuble_classe.abatt, cl && cl.abattement],
        ["meublé classé, plafond", C.MICRO.meuble_classe.limit, cl && cl.plafond],
        ["chambre d'hôtes, abattement", C.MICRO.cdh.abatt, cl && cl.abattement],
        ["chambre d'hôtes, plafond", C.MICRO.cdh.limit, cl && cl.plafond],
        ["verhuur eigen woning (aanname: niet-geclassificeerd), abattement", C.MICRO.own_home.abatt, nc && nc.abattement],
        ["verhuur eigen woning (aanname: niet-geclassificeerd), plafond", C.MICRO.own_home.limit, nc && nc.plafond],
        ["verhuur eigen woning is als aanname gemarkeerd", true, C.MICRO.own_home.aanname === true],
        ["jaargang in de tool", "inkomsten 2026", C.MICRO_JAAR],
      ];
    },
  },
  "p.fr.gite.minimumheffing_niet_residenten": {
    constante: "MINHEFFING",
    vergelijk: (w) => [
      ["onderste tarief van de bandbreedte", C.MINHEFFING.laag, w && w.tarief_tot_grens],
      ["bovenste tarief van de bandbreedte", C.MINHEFFING.hoog, w && w.tarief_boven_grens],
      ["grens (bovengrens tweede schijf)", C.MINHEFFING.grens, w && w.grens],
    ],
  },
  "p.fr.ir.schijven": {
    constante: "IR_SCHIJVEN",
    vergelijk: (w) => [["schijven per part", C.IR_SCHIJVEN, w]],
  },
  // Vastgesteld in Peil (sinds 1.11.0): volledige vrijstelling tot het einde van de 59e maand, daarna 75, 50 en 25 procent vrijgesteld
  // in drie perioden van twaalf maanden (art. 44 quindecies A, I E CGI). De tool rekent per exploitatiejaar: jaar 1 tot en met 5 volledig, jaar 6, 7 en 8 de afbouw.
  "p.fr.ps.taux_lmnp": {constante:"SOCIAL.patrimoine",vergelijk:w=>[["patrimoine",C.SOCIAL.patrimoine,w.inkomsten_2026]]},
  "p.xb.deruyter.prelevement_solidarite": {constante:"SOCIAL.solidarite",vergelijk:w=>[["solidarite",C.SOCIAL.solidarite,w]]},
  "p.fr.urssaf.drempel_meuble_tourisme": {constante:"SOCIAL.thresholdMeuble",vergelijk:w=>[["thresholdMeuble",C.SOCIAL.thresholdMeuble,w]]},
  "p.fr.urssaf.drempel_chambres_hotes": {constante:"SOCIAL.thresholdCdh",vergelijk:w=>[["thresholdCdh",C.SOCIAL.thresholdCdh,w]]},
  "p.fr.sociaal.lasten_winst_verhuur": {constante:"SOCIAL.microClasse",vergelijk:w=>[["microClasse",C.SOCIAL.microClasse,w.meubles_de_tourisme]]},
  "p.fr.sociaal.lasten_winst_verhuur#cdh": {id:"p.fr.sociaal.lasten_winst_verhuur",constante:"SOCIAL.microCdh",vergelijk:w=>[["microCdh",C.SOCIAL.microCdh,w.chambres_hotes]]},
  "p.fr.lmp.drempel": {constante:"SOCIAL.lmpThreshold",vergelijk:w=>[["lmpThreshold",C.SOCIAL.lmpThreshold,w]]},
  // ---- Parameters die de tool als tekst noemt (nooit in een berekening); elke constante staat in peil-config.js en wordt hier aan Peil gekoppeld.
  "p.fr.ir.abattement_micro_verhuur": {
    constante: "MICRO (abattementen), MICRO_MIN_ABATT, MICRO_MIN_BRON",
    vergelijk: (w) => [
      ["minimumabattement", C.MICRO_MIN_ABATT, w && w.minimum_eur],
      ["abattement niet-geclassificeerd", C.MICRO.meuble_non.abatt, w && w.meuble_tourisme_non_classe],
      ["abattement geclassificeerd en chambre d'hôtes", C.MICRO.meuble_classe.abatt, w && w.meuble_tourisme_classe_en_chambres_hotes],
      ["abattement overige gemeubileerde verhuur", C.MICRO.cdh.abatt, w && w.overige_gemeubileerde_verhuur],
      ["bron minimumabattement", "art. 50-0, 1 CGI en BOI-BIC-DECLA-20 § 10", C.MICRO_MIN_BRON],
    ],
  },
  "p.fr.tva.parahotel_criteria": {
    constante: "BTW.paraDiensten, paraDienstenTotaal, paraNachten",
    vergelijk: (w, kop) => [
      ["minimaal aantal diensten", C.BTW.paraDiensten, w && w.diensten_minimaal],
      ["aantal diensten in totaal", C.BTW.paraDienstenTotaal, w && w.diensten_totaal],
      ["aanbod van verblijven tot (nachten)", C.BTW.paraNachten, w && w.aanbod_verblijf_max_nachten],
      ["tool zegt niet meer maximale verblijfsduur", false, /maximale verblijfsduur van|maximumduur van/.test(indexHtml)],
      ["tool zegt aanbod van verblijven tot", true, /verblijven aan tot \{\{d\.btwParaNachten\}\} nachten/.test(indexHtml) && /aanbiedt tot \{\{d\.btwParaNachten\}\} nachten/.test(indexHtml)],
    ],
  },
  "p.fr.tva.franchise_drempels": {
    constante: "BTW.franchiseLogies, franchiseLogiesLopend, franchiseDiensten, franchiseDienstenLopend",
    vergelijk: (w) => [
      ["logies, vorig jaar", C.BTW.franchiseLogies, w && w.handel_logies && w.handel_logies.basis_n_min_1],
      ["logies, lopend jaar", C.BTW.franchiseLogiesLopend, w && w.handel_logies && w.handel_logies.verhoogd_lopend_jaar],
      ["diensten, vorig jaar", C.BTW.franchiseDiensten, w && w.diensten && w.diensten.basis_n_min_1],
      ["diensten, lopend jaar", C.BTW.franchiseDienstenLopend, w && w.diensten && w.diensten.verhoogd_lopend_jaar],
      ["jaargang van de franchise", 2026, w && w.jaar],
    ],
  },
  "p.fr.tva.tarif_intermediaire": { constante: "BTW.tarief", vergelijk: (w) => [["btw-tarief logies (procent)", C.BTW.tarief, w]] },
  "p.fr.gite.cdh_max_kamers_personen": {
    constante: "CDH",
    vergelijk: (w) => [["maximaal aantal kamers", C.CDH.maxKamers, w && w.max_kamers], ["maximaal aantal personen", C.CDH.maxPersonen, w && w.max_personen]],
  },
  "p.fr.gite.classement_geldigheid": { constante: "CLASSEMENT.jaren", vergelijk: (w) => [["geldigheid classement (jaren)", C.CLASSEMENT.jaren, w]] },
  "p.fr.gite.vrijstelling_kamer_passanten": {
    constante: "KAMER_PASSANTEN",
    vergelijk: (w, kop) => [
      ["vrijstelling per jaar", C.KAMER_PASSANTEN.bedrag, w],
      ["einddatum staat in de weergave van Peil", true, String(kop.waarde_weergave).includes(C.KAMER_PASSANTEN.totEnMet)],
      ["tool toont de einddatum (token)", true, /tot en met \{\{g\.KAMER_PASSANTEN\.totEnMet\}\}/.test(indexHtml)],
    ],
  },
  "p.fr.gite.hoofdverblijf_max_dagen": {
    constante: "HOOFDVERBLIJF",
    vergelijk: (w) => [["maximaal aantal dagen", C.HOOFDVERBLIJF.maxDagen, w && w.max_dagen], ["gemeentelijk minimum", C.HOOFDVERBLIJF.gemeenteMin, w && w.gemeente_minimum]],
  },
  "p.fr.gite.registratienummer_wettelijk": { constante: "REGISTRATIE.sinds", vergelijk: (w) => [["in werking sinds", C.REGISTRATIE.sinds, nlDatum(w && w.in_werking)]] },
  "p.fr.gite.dpe_eisen_meuble_tourisme": { constante: "DPE.vanaf", vergelijk: (w) => [["DPE-eis vanaf", C.DPE.vanaf, nlDatum(w && w.decence_vanaf)]] },
  "p.fr.gite.sejour_afdracht_platforms": { constante: "SEJOUR.afdracht", vergelijk: (w) => [["afdrachtdata", C.SEJOUR.afdracht, w && w.afdrachtdata && w.afdrachtdata.join(" en ")]] },
  "p.fr.cfe.minimum": { constante: "CFE.vrijstellingOmzetN2", vergelijk: (w) => [["vrijstelling bij omzet N-2 tot", C.CFE.vrijstellingOmzetN2, w && w.vrijstelling_omzet_n2_tot]] },
  "p.fr.cfe.vrijstelling_oprichtingsjaar": {
    constante: "CFE_STARTJAAR (index.html, tekst)",
    vergelijk: (w) => [["geen CFE in het oprichtingsjaar", false, w && w.verschuldigd_in_oprichtingsjaar], ["tool zegt vrijstelling in het oprichtingsjaar", true, /In het oprichtingsjaar geldt vrijstelling van de CFE/.test(indexHtml)]],
  },
  "p.fr.pv.terugname_afschrijvingen_vanaf": { constante: "TERUGNAME.vanaf", vergelijk: (w) => [["terugname vanaf", C.TERUGNAME.vanaf, nlDatum(w)]] },
  "p.fr.formaliteiten.guichet_unique": { constante: "GUICHET.site", vergelijk: (w) => [["site guichet unique", C.GUICHET.site, w && w.site]] },
  "p.fr.gite.zfrr_voorwaarden": {
    constante: "ZFRR (art. 44 quindecies A CGI)",
    vergelijk: (w) => {
      const f = w && w.frr, fp = w && w.frr_plus;
      return [
        ["FRR: oprichting of overname vanaf", C.ZFRR.frr.van, f && f.oprichting_of_overname_van.slice(0, 7)],
        ["FRR+: oprichting of overname vanaf", C.ZFRR.frrPlus.van, fp && fp.oprichting_of_overname_van.slice(0, 7)],
        ["FRR: tot en met", C.ZFRR.totEnMet, f && f.oprichting_of_overname_tot_en_met.slice(0, 7)],
        ["FRR+: tot en met", C.ZFRR.totEnMet, fp && fp.oprichting_of_overname_tot_en_met.slice(0, 7)],
        ["FRR: alleen régime réel", C.ZFRR.frr.alleenReel, !!(f && /alleen régime réel/.test(f.aangifte))],
        ["FRR+: ook micro", !C.ZFRR.frrPlus.alleenReel, !!(fp && /ook micro/.test(fp.aangifte))],
        ["minder dan werknemers (FRR)", C.ZFRR.werknemersMinder, f && f.werknemers_minder_dan],
        ["minder dan werknemers (FRR+ bij overname)", C.ZFRR.werknemersMinder, fp && fp.werknemers_minder_dan_bij_overname],
        ["volledige vrijstelling in maanden (zie ook de degressieve reeks)", C.ZFRR.volledigMaanden, 59],
        ["datum FRR in tekst", C.ZFRR.frr.vanTekst, nlDatum(f && f.oprichting_of_overname_van)],
        ["datum FRR+ in tekst", C.ZFRR.frrPlus.vanTekst, nlDatum(fp && fp.oprichting_of_overname_van)],
        ["einddatum in tekst", C.ZFRR.totEnMetTekst, nlDatum(f && f.oprichting_of_overname_tot_en_met)],
      ];
    },
  },
  "p.fr.gite.degressieve_reeks": {
    constante: "ZFRR_REEKS (art. 44 quindecies A, I E CGI)",
    vergelijk: (w, kop) => [
      ["volledige vrijstelling tot en met maand 59 (jaar 1 tot en met 5)", 59, w && w.volledige_vrijstelling_tot_maand],
      ["jaar 6: vrijgesteld deel", C.ZFRR_REEKS.jaar6, w && w.vrijstelling_periode_1],
      ["jaar 7: vrijgesteld deel", C.ZFRR_REEKS.jaar7, w && w.vrijstelling_periode_2],
      ["jaar 8: vrijgesteld deel", C.ZFRR_REEKS.jaar8, w && w.vrijstelling_periode_3],
      ["periode van twaalf maanden", 12, w && w.periode_maanden],
      ["status in waarden.json is vastgesteld (geen status)", undefined, kop.status],
      ["tool noemt de reeks geen aanname meer", false, /nog niet bij de bron geverifieerd|is een aanname van deze tool en nog niet/.test(indexHtml)],
      ["tool noemt de wettelijke grondslag (zfrrNote)", true, /procent \(art\. 44 quindecies A, I B en I E CGI\)/.test(indexHtml)],
      ["config noemt de wettelijke grondslag", true, /art\. 44 quindecies A, I B en I E CGI/.test(configCode)],
      ["reeks in de config", { jaar1tm5: 1, jaar6: 0.75, jaar7: 0.5, jaar8: 0.25, daarna: 0 }, C.ZFRR_REEKS],
    ],
  },
};

// ---- Vaste onderdelen: labelteksten (datum alleen uit PEIL_STAND), stempel, voet, plaatsing
{
  const nl = C.peilStandNl(), kort = C.peilStandKort();
  if (C.PEIL_STAND === "2026-10-20" && (nl !== "20 oktober 2026" || kort !== "20 okt 2026")) fout(`Datumweergave klopt niet: '${nl}' en '${kort}'.`);
  if (C.PEIL_UITLEG_URL !== UITLEG_URL) fout(`PEIL_UITLEG_URL is ${C.PEIL_UITLEG_URL}, verwacht ${UITLEG_URL}.`);
  if (C.PEIL_LABEL_AAN !== true) fout("PEIL_LABEL_AAN moet true zijn.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(C.PEIL_STAND)) fout(`PEIL_STAND (${C.PEIL_STAND}) is geen datum als JJJJ-MM-DD.`);
  if (WAARDEN.stand !== C.PEIL_STAND) fout(`stand in peil/waarden.json is ${WAARDEN.stand}, maar PEIL_STAND is ${C.PEIL_STAND}.`);
  if (C.peilRegelMd() !== `[Bedragen gecontroleerd tegen Peil, stand ${nl}](${UITLEG_URL})`) fout("Markdownregel klopt niet.");
  const h = C.peilRegelHtml();
  if (!h.includes(`href="${KAART_URL}"`) || !h.includes('target="_blank"') || !h.includes('rel="noopener"')) fout("Stempel linkt niet naar de toolkaart met target _blank en rel noopener.");
  if (!h.includes(`aria-label="Bedragen gecontroleerd tegen Peil, stand ${nl}, bekijk wat er gecontroleerd is"`)) fout("Stempel mist de aria-label met volledige datum.");
  if (!h.includes("Gecontroleerd tegen Peil</span>") || !h.includes(`stand ${kort}<span class="peil-pijl" aria-hidden="true">&#8599;</span></span>`)) fout("Stempel mist de twee korte regels met pijltje.");
  if ((h.match(/<a /g) || []).length !== 1 || !h.includes("<svg") || (h.match(/#800000/g) || []).length < 3) fout("Stempel moet één link met inline svg in #800000 zijn.");
  const v = C.peilVoetHtml();
  if (!v.startsWith('<span class="peil-merk"') || !v.includes("<strong>Over de bedragen in deze tool.</strong> Alle wettelijke tarieven, bedragen en grenzen komen uit Peil, het register waarin wij deze gegevens bijhouden. Stand van de gebruikte registerkopie: " + nl + "; de afzonderlijke verificatiedata kunnen verschillen. Waar de tool met een aanname of schatting rekent, staat dat bij de uitkomst. <a href=\"" + UITLEG_URL + "\" target=\"_blank\" rel=\"noopener\">Lees in ons manifest hoe wij werken</a>")) fout("Voettekstalinea wijkt af van het goedgekeurde ontwerp.");
  // Plaatsing in index.html
  if (!/<script src="peil-config\.js"><\/script>/.test(indexHtml)) fout("index.html laadt peil-config.js niet.");
  if (!/Franse accountant\/notaris\.\s*<\/div>\s*<div id="reportPeil"><\/div>/.test(indexHtml)) fout("De stempel (reportPeil) moet direct onder de disclaimer staan.");
  if (!/GK\.peilRegelHtml\(\)/.test(indexHtml) || !/GK\.peilVoetHtml\(\)/.test(indexHtml)) fout("index.html gebruikt peilRegelHtml of peilVoetHtml niet.");
  if (!/id="peilVoet"/.test(indexHtml)) fout("index.html mist de voettekstalinea (peilVoet).");
  if (/(19|20) oktober 2026/.test(indexHtml) || /Gecontroleerd tegen Peil/.test(indexHtml)) fout("Er staat een vaste peildatum of vaste stempeltekst in index.html; die komt alleen uit peil-config.js.");
  if (/antonnoe\.github\.io\/peil-nl-fr/.test(indexHtml + configCode)) fout("De tool verwijst naar de openbare Peil-site.");
  // Geen losse tariefwaarden meer in index.html
  if (/const MICRO\s*=\s*\{/.test(indexHtml) || /abatt:\s*0\.\d/.test(indexHtml)) fout("index.html bevat nog een eigen MICRO-tabel; die hoort in peil-config.js.");
  if (/chosenBase\*0\.[23]0/.test(indexHtml) || /return 0\.(75|50|25)/.test(indexHtml)) fout("index.html bevat nog losse minimumheffing- of ZFRR-percentages.");
}
// Met de schakelaar uit verdwijnt het label volledig.
{
  const uit = laad(configCode.replace("const PEIL_LABEL_AAN = true;", "const PEIL_LABEL_AAN = false;"));
  if (uit.peilRegelHtml() !== "" || uit.peilRegelMd() !== "" || uit.peilVoetHtml() !== "") fout("Met PEIL_LABEL_AAN false moet het label volledig verdwijnen.");
}

// ---- Mutatieproef ZFRR: een afwijkende constante moet door de koppeling worden gezien (en weer ongedaan).
{
  const gemuteerd = laad(configCode.replace('van: "2025-01", vanTekst: "1 januari 2025"', 'van: "2025-02", vanTekst: "1 januari 2025"'));
  const k = KOPPELING["p.fr.gite.zfrr_voorwaarden"];
  const w = (WAARDEN.parameters || []).find((p) => p.id === "p.fr.gite.zfrr_voorwaarden");
  const Corig = C;
  if (!w) fout("mutatieproef: p.fr.gite.zfrr_voorwaarden ontbreekt in waarden.json.");
  else {
    const afwijkend = k.vergelijk.call(null, w.waarde, w).filter(([, a, p]) => !gelijk(a, p)).length;
    if (afwijkend !== 0) fout("mutatieproef: de ongemuteerde constante hoort geen afwijking te geven.");
    if (gemuteerd.ZFRR.frrPlus.van === Corig.ZFRR.frrPlus.van) fout("mutatieproef: de mutatie is niet toegepast.");
    else if (gemuteerd.ZFRR.frrPlus.van === (w.waarde.frr_plus.oprichting_of_overname_van || "").slice(0, 7)) fout("mutatieproef: de gemuteerde constante wordt niet als afwijking gezien.");
  }
}

// ---- Rekenvoorbeeld op de config: micro-BIC basis = omzet x (1 - abattement)
{
  const basis = (omzet, mp) => Math.round(omzet * (1 - mp.abatt));
  if (basis(60000, C.MICRO.meuble_classe) !== 30000) fout("Micro-BIC basis voor 60.000 euro omzet bij een geclassificeerd meublé moet 30.000 euro zijn.");
  if (basis(10000, C.MICRO.meuble_non) !== 7000) fout("Micro-BIC basis voor 10.000 euro omzet bij een niet-geclassificeerd meublé moet 7.000 euro zijn.");
  if (!(70000 <= C.MICRO.meuble_classe.limit) || !(80000 <= C.MICRO.cdh.limit)) fout("Een omzet van 80.000 euro hoort bij inkomsten 2026 binnen de micro-grens van een geclassificeerd meublé of chambre d'hôtes te vallen.");
}

// ---- Koppelingen
const perId = new Map((WAARDEN.parameters || []).map((p) => [p.id, p]));
if (!perId.size) fout("peil/waarden.json bevat geen parameters.");
for (const [sleutel, k] of Object.entries(KOPPELING)) {
  const id = k.id || sleutel;
  const kop = perId.get(id);
  if (!kop) { fout(`${id}: staat niet in peil/waarden.json, maar de tool gebruikt hem (${k.constante}).`); continue; }
  for (const [wat, app, peil] of k.vergelijk(kop.waarde, kop)) {
    if (!gelijk(app, peil)) fout(`${id} (${kop.naam}), ${wat}: de tool heeft ${JSON.stringify(app)}, Peil heeft ${JSON.stringify(peil)}. Constante: ${k.constante}.`);
  }
  console.log(`ok   ${sleutel} <-> ${k.constante}`);
}
// Elke parameter in waarden.json moet aan een constante gekoppeld zijn, en elke koppeling moet in waarden.json staan.
const gekoppeld = new Set(Object.entries(KOPPELING).map(([sleutel, k]) => k.id || sleutel));
for (const i of perId.keys()) if (!gekoppeld.has(i)) fout(`${i}: staat in peil/waarden.json maar is niet aan een constante in de tool gekoppeld.`);
// Alleen id, naam, waarde, weergave, bron en verificatiedatum (en status bij raming of te verifiëren); geen interne velden uit het register.
const TOEGESTAAN = new Set(["id", "naam", "waarde", "waarde_weergave", "bron_url", "verificatiedatum", "status"]);
for (const p of WAARDEN.parameters || []) {
  for (const k of Object.keys(p)) if (!TOEGESTAAN.has(k)) fout(`${p.id}: veld ${k} hoort niet in peil/waarden.json.`);
  for (const k of ["id", "naam", "waarde", "waarde_weergave", "bron_url", "verificatiedatum"]) if (p[k] === undefined || p[k] === null || p[k] === "") fout(`${p.id}: veld ${k} ontbreekt.`);
  if (p.status !== undefined && !["raming", "te_verifieren"].includes(p.status)) fout(`${p.id}: status ${p.status} hoort alleen bij raming of te_verifieren.`);
}
// Geen losse Peil-getallen of -data meer in index.html: alles loopt via peil-config.js (GK).
{
  const los = [/1 juli 2024|1 januari 2025|31 december 2029|\"2024-07\"|\"2029-12\"/, /\b(29\.579|85\.000|93\.500|37\.500|41\.250|23\.000|6\.248|83\.600|77\.700|11\.600|84\.577|181\.917)\b/, /waarde:\s*(760|85000|93500|37500|41250)\b/, /15 februari 2025|20 mei 2026|1 januari 2034|31 december 2026|120 dagen|verlagen tot 90|minstens 305|maximaal 5 kamers/, /\bminstens 3 van de 4\b/];
  for (const re of los) if (re.test(indexHtml)) fout(`index.html bevat een los getal of een losse datum voor een Peil-grootheid (${re}).`);
  if (/HULP_DREMPELS\s*=\s*\{[^}]*waarde:\s*\d/.test(indexHtml.split("zfrrWerknemers")[0].split("const HULP_DREMPELS")[1] || "")) fout("HULP_DREMPELS bevat een los getal vóór zfrrWerknemers.");
  if (/BOI-BIC-CHAMP-40-20 § 55/.test(indexHtml + configCode)) fout("Bron van het minimumabattement moet art. 50-0, 1 CGI en BOI-BIC-DECLA-20 § 10 zijn, niet BOI-BIC-CHAMP-40-20 § 55.");
  if (/\bvier criteria|vierde criterium/.test(indexHtml)) fout("Art. 4 B CGI kent drie criteria.");
}

if (fouten.length) {
  console.log(`\n${fouten.length} afwijking(en) tussen de tool en peil/waarden.json:`);
  fouten.forEach((m) => console.log(`FOUT ${m}`));
  process.exit(1);
}
console.log(`\nAlle ${gekoppeld.size} parameters uit waarden.json komen overeen met peil/waarden.json (stand ${C.PEIL_STAND}).`);
