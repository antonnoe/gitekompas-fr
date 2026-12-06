/* GîteKompas FR: vaste waarden en Peil-label op één plek.
   De waarden komen uit Peil, het parameterregister van Communities Abroad (privé); peil/waarden.json is de kopie en tests/peil.test.mjs bewaakt dat dit bestand ermee overeenkomt.
   Bij elke controle alleen PEIL_STAND aanpassen (en peil/waarden.json). */
(function (g) {
  "use strict";

  // Micro-BIC (art. 50-0 CGI), inkomsten 2026. Bron: Brochure pratique IR 2026 en fiche F23267 (Peil: p.fr.micro.bic_verhuur, gecontroleerd 19 oktober 2026).
  // Voor inkomsten 2025 gold voor geclassificeerde meublés en chambres d'hôtes een plafond van 77.700 euro (zelfde abattement); het niet-geclassificeerde plafond is 15.000 euro bij 30 procent.
  const MICRO = {
    meuble_non:    { abatt: 0.30, limit: 15000, label: "Meublé non classé" },
    meuble_classe: { abatt: 0.50, limit: 83600, label: "Meublé classé" },
    cdh:           { abatt: 0.50, limit: 83600, label: "Chambre d’hôtes" },
    // Aanname van de tool: verhuur van de eigen woning aan toeristen wordt als niet-geclassificeerd meublé gerekend. Peil kent deze categorie niet apart.
    own_home:      { abatt: 0.30, limit: 15000, label: "Verhuur eigen woning (indicatief)", aanname: true }
  };
  const MICRO_JAAR = "inkomsten 2026";

  // Minimumabattement micro-BIC: het abattement bedraagt minstens 305 euro (Peil: p.fr.ir.abattement_micro_verhuur; art. 50-0, 1 CGI en BOI-BIC-DECLA-20 § 10).
  const MICRO_MIN_ABATT = 305;
  const MICRO_MIN_BRON = "art. 50-0, 1 CGI en BOI-BIC-DECLA-20 § 10";

  // Minimumheffing niet-residenten (art. 197 A CGI): 20 procent tot en met de grens (bovengrens van de tweede schijf, art. 197 I 1, inkomsten 2025) en 30 procent over het deel daarboven (Peil: p.fr.gite.minimumheffing_niet_residenten).
  const MINHEFFING = { laag: 0.20, hoog: 0.30, grens: 29579 };

  // Barème impôt sur le revenu per part, inkomsten 2025 (art. 197 I 1 CGI, LF 2026; Peil: p.fr.ir.schijven). Alleen gebruikt om het gemiddelde tarief (taux moyen) bij de minimumheffing van art. 197 A te bepalen; zonder décote, die geldt niet voor niet-residenten.
  const IR_SCHIJVEN = [
    { tot: 11600, tarief: 0 },
    { tot: 29579, tarief: 0.11 },
    { tot: 84577, tarief: 0.30 },
    { tot: 181917, tarief: 0.41 },
    { tot: null, tarief: 0.45 }
  ];

  // Afbouw van de ZFRR-vrijstelling per exploitatiejaar: volledig tot het einde van de 59e maand, daarna belast voor een kwart, de helft en driekwart, dus vrijgesteld 75, 50 en 25 procent (art. 44 quindecies A, I B en I E CGI, LEGIARTI000053564785, gelezen 26-10-2026). In Peil vastgesteld als p.fr.gite.degressieve_reeks (sinds Peil 1.11.0).
  const ZFRR_REEKS = { jaar1tm5: 1.0, jaar6: 0.75, jaar7: 0.50, jaar8: 0.25, daarna: 0 };

  // ZFRR-voorwaarden (Peil: p.fr.gite.zfrr_voorwaarden; art. 44 quindecies A, I A, I B, V en IX CGI; BOI-BIC-CHAMP-80-10-75-10 § 150). FRR: oprichting of overname vanaf 1 juli 2024, alleen onder een régime réel. FRR+: vanaf 1 januari 2025, ook onder micro-BIC (art. 50-0 CGI). Beide tot en met 31 december 2029 en minder dan elf werknemers; volledige vrijstelling tot het einde van de 59e maand (afbouw: ZFRR_REEKS).
  const ZFRR = { frr: { van: "2024-07", vanTekst: "1 juli 2024", alleenReel: true }, frrPlus: { van: "2025-01", vanTekst: "1 januari 2025", alleenReel: false }, totEnMet: "2029-12", totEnMetTekst: "31 december 2029", werknemersMinder: 11, volledigMaanden: 59 };

  // Waarden die de tool alleen als tekst noemt (nooit in een berekening). Elke constante is een Peil-parameter; tests/peil.test.mjs koppelt ze aan peil/waarden.json.
  // Btw logies: p.fr.tva.parahotel_criteria (aanbod van verblijven tot 30 nachten), p.fr.tva.franchise_drempels (diensten en logies, 2026), p.fr.tva.tarif_intermediaire.
  const BTW = { paraNachten: 30, paraDiensten: 3, paraDienstenTotaal: 4, franchiseLogies: 85000, franchiseLogiesLopend: 93500, franchiseDiensten: 37500, franchiseDienstenLopend: 41250, tarief: 10 };
  // Chambre d'hôtes (p.fr.gite.cdh_max_kamers_personen), classement (p.fr.gite.classement_geldigheid).
  const CDH = { maxKamers: 5, maxPersonen: 15 };
  const CLASSEMENT = { jaren: 5 };
  // Vrijstelling kamer aan passanten (p.fr.gite.vrijstelling_kamer_passanten, art. 35 bis II CGI): 760 euro per jaar voor verhuur tot en met 31 december 2026.
  const KAMER_PASSANTEN = { bedrag: 760, totEnMet: "31 december 2026" };
  // Meublé de tourisme in het hoofdverblijf (p.fr.gite.hoofdverblijf_max_dagen), registratienummer (p.fr.gite.registratienummer_wettelijk), DPE (p.fr.gite.dpe_eisen_meuble_tourisme).
  const HOOFDVERBLIJF = { maxDagen: 120, gemeenteMin: 90 };
  const REGISTRATIE = { sinds: "20 mei 2026" };
  const DPE = { vanaf: "1 januari 2034" };
  // Taxe de séjour, afdracht door platforms (p.fr.gite.sejour_afdracht_platforms).
  const SEJOUR = { afdracht: "30 juni en 31 december" };
  // CFE (p.fr.cfe.vrijstelling_oprichtingsjaar, p.fr.cfe.minimum): vrijstelling bij omzet N-2 tot en met dit bedrag.
  const CFE = { vrijstellingOmzetN2: 5000 };
  // Terugname afschrijvingen LMNP bij verkoop (p.fr.pv.terugname_afschrijvingen_vanaf).
  const TERUGNAME = { vanaf: "15 februari 2025" };
  // Guichet unique (p.fr.formaliteiten.guichet_unique).
  const GUICHET = { site: "formalites.entreprises.gouv.fr" };

  // Peil-label. Zolang PEIL_LABEL_AAN false is, toont de tool niets over Peil.
  const SOCIAL = {"patrimoine":0.186,"solidarite":0.075,"thresholdMeuble":23000,"thresholdCdh":6248,"microClasse":0.06,"microCdh":0.212,"lmpThreshold":23000};
  const PEIL_STAND = "2026-12-06";
  const PEIL_LABEL_AAN = true;
  const PEIL_UITLEG_URL = "https://infofrankrijk.com/ons-manifest-hoe-wij-werken/";
  // Toolkaart van deze tool; de Peil-stempel linkt hiernaartoe (het manifest blijft de link in de voettekstalinea).
  const PEIL_KAART_URL = "https://communitiesabroad.com/manifest/tool/gitekompas-fr";
  const MAANDEN_NL = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];
  const MAANDEN_KORT = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];
  const escapeHtml = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[m]));
  function peilStandNl() {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(PEIL_STAND);
    return m ? `${parseInt(m[3], 10)} ${MAANDEN_NL[parseInt(m[2], 10) - 1]} ${m[1]}` : PEIL_STAND;
  }
  function peilStandKort() {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(PEIL_STAND);
    return m ? `${parseInt(m[3], 10)} ${MAANDEN_KORT[parseInt(m[2], 10) - 1]} ${m[1]}` : PEIL_STAND;
  }
  const PEIL_MERK = `<span class="peil-merk" aria-hidden="true">&#10003;</span>`;
  // Compacte stempelknop: merkteken met dubbele ring en vinkje, twee korte regels, het geheel is één link naar het manifest.
  function peilRegelHtml() {
    if (!PEIL_LABEL_AAN) return "";
    const aria = `Bedragen gecontroleerd tegen Peil, stand ${peilStandNl()}, bekijk wat er gecontroleerd is`;
    return `<div class="peil-stempel-rij"><a class="peil-stempel" href="${PEIL_KAART_URL}" target="_blank" rel="noopener" aria-label="${escapeHtml(aria)}"><svg viewBox="0 0 40 40" aria-hidden="true" focusable="false"><circle cx="20" cy="20" r="18.5" fill="#fff" stroke="#800000" stroke-width="1.6"/><circle cx="20" cy="20" r="14.5" fill="none" stroke="#800000" stroke-width="1"/><path d="M13.5 20.5 L18 25 L26.5 15.5" fill="none" stroke="#800000" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg><span class="peil-stempel__tk" aria-hidden="true"><span class="peil-stempel__t1">Gecontroleerd tegen Peil</span><span class="peil-stempel__t2">stand ${escapeHtml(peilStandKort())}<span class="peil-pijl" aria-hidden="true">&#8599;</span></span></span></a></div>`;
  }
  function peilRegelMd() {
    if (!PEIL_LABEL_AAN) return "";
    return `[Bedragen gecontroleerd tegen Peil, stand ${peilStandNl()}](${PEIL_UITLEG_URL})`;
  }
  function peilVoetHtml() {
    if (!PEIL_LABEL_AAN) return "";
    return `${PEIL_MERK}<strong>Over de bedragen in deze tool.</strong> Alle wettelijke tarieven, bedragen en grenzen komen uit Peil, het register waarin wij deze gegevens bijhouden. Stand van de gebruikte registerkopie: ${escapeHtml(peilStandNl())}; de afzonderlijke verificatiedata kunnen verschillen. Waar de tool met een aanname of schatting rekent, staat dat bij de uitkomst. <a href="${PEIL_UITLEG_URL}" target="_blank" rel="noopener">Lees in ons manifest hoe wij werken</a>`;
  }

  g.GK_CONFIG = { MICRO, MICRO_JAAR, MICRO_MIN_ABATT, MICRO_MIN_BRON, BTW, CDH, CLASSEMENT, KAMER_PASSANTEN, HOOFDVERBLIJF, REGISTRATIE, DPE, SEJOUR, CFE, TERUGNAME, GUICHET, MINHEFFING, IR_SCHIJVEN, ZFRR_REEKS, ZFRR, SOCIAL, PEIL_STAND, PEIL_LABEL_AAN, PEIL_UITLEG_URL, PEIL_KAART_URL, peilStandNl, peilStandKort, peilRegelHtml, peilRegelMd, peilVoetHtml };
})(typeof window !== "undefined" ? window : globalThis);
