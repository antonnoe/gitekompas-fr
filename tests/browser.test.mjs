// Echte-browsertest met Playwright (Chromium): laden, invullen, rapport zonder invoer, localStorage met XSS-payload, reset.
// Lokaal draaien: node tests/browser.test.mjs  (vereist het pakket "playwright" met een Chromium-installatie; zie CLAUDE.md).
// Zonder netwerk: alle externe verzoeken (lettertypen, adreszoeker) worden afgebroken; de pagina wordt als bestand geladen.
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const url = new URL("../index.html", import.meta.url);
const KEY = "gitekompas_v1";
const YR = new Date().getFullYear();
let n = 0;
const ok = (v, m) => { n++; if (!v) throw new Error("FOUT: " + m); };

const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 }, locale: "nl-NL" });
  const page = await ctx.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  await page.route(/^(?!file:)/, r => r.abort());
  await page.addInitScript(() => { window.__dialogs = 0; });

  // 1. Laden en lege sessie.
  await page.goto(url.href);
  ok((await page.title()).length > 0 && await page.locator("#t1").isVisible(), "pagina laadt, tab 1 zichtbaar");
  ok((await page.locator("#dashMetrics").innerText()).includes("Nog open"), "dashboard zegt Nog open zonder invoer");

  // 2. Rapport zonder invoer, als print-weergave.
  await page.click('[data-tab="t7"]');
  await page.emulateMedia({ media: "print" });
  const printText = await page.locator("body").innerText();
  ok(!/Tab 7/.test(printText), "geen kop Tab 7 in de printversie");
  ok(printText.includes("Voorlopig, onbevestigd"), "vaste regel Voorlopig, onbevestigd in print");
  ok(!printText.includes("20.000"), "geen € 20.000 in de printversie");
  const report = await page.locator("#report").innerText();
  ok(report.includes("Nog open") && !/€\s?\d/.test(await page.locator("#reportKPIs").innerText()), "geen bedrag als kerncijfer");
  ok(!/\b(mixed|seasonal|yearround|eea)\b/.test(report), "geen ruwe enumwaarden");
  ok((report.match(/V2-ontwikkeling/g) || []).length === 1, "één versievermelding");
  await page.emulateMedia({ media: "screen" });

  // 3. Invullen: Tab 1 met sociaal Onbekend telt als afgerond.
  await page.click('[data-tab="t1"]');
  await page.selectOption("#residentie", "non");
  await page.selectOption("#sociaal", "unknown");
  await page.selectOption("#soort", "meuble");
  await page.selectOption("#classificatie", "geclassificeerd");
  await page.fill("#start", `${YR}-07`);
  ok((await page.locator("#qualityLabel").innerText()).trim() === "30/100", "Tab 1 met Onbekend geeft 30/100");

  // Project, kosten, marketing en omzetbron; startjaar juli van het huidige jaar: 184 dagen, 30% van 184 = 55 nachten x 100 = 5.500.
  await page.click('[data-tab="t2"]');
  await page.fill("#eigenGebruik", "0");
  await page.selectOption("#projectConfirmed", "yes");
  await page.click('[data-tab="t3"]');
  await page.selectOption("#costsConfirmed", "yes");
  await page.click('[data-tab="t5"]');
  await page.fill("#avgPrice", "100");
  await page.fill("#occMid", "30");
  await page.fill("#shareAirbnb", "100"); await page.fill("#shareBooking", "0"); await page.fill("#shareDirect", "0");
  await page.fill("#feeAirbnb", "15");
  await page.selectOption("#marketingConfirmed", "yes");
  await page.click('[data-tab="t4"]');
  await page.selectOption("#omzetBron", "mid");
  ok((await page.locator("#startjaar").inputValue()) === "nee", "standaard Nee blijft staan tot de gebruiker kiest");
  const hint = await page.locator("#startjaarHint").innerText();
  ok(await page.locator("#startjaarHint").isVisible() && hint.includes(`Je startmaand is ${YR}-07, dus waarschijnlijk: Ja, dit is het startjaar`), "hulpregel met suggestie bij het startjaarveld: " + hint);
  await page.selectOption("#startjaar", "start");
  const dash = await page.locator("#dashMetrics").innerText();
  ok(dash.includes("5.500"), "startjaar-omzet 5.500 in het dashboard: " + dash.replace(/\n/g, " "));
  ok((await page.locator("#startjaarWarn").isVisible()) === false, "geen startjaarwaarschuwing bij consistente invoer");
  await page.selectOption("#startjaar", "nee");
  ok(await page.locator("#startjaarWarn").isVisible(), "waarschuwing bij tegenstrijdige invoer");
  ok((await page.locator("#startjaar").inputValue()) === "nee", "veld niet stilzwijgend gewijzigd");

  // 3b. Btw-keuze, btw-regel in het rapport en niet-resident-regel (GK-002, GK-006).
  await page.click('[data-tab="t5"]');
  ok((await page.locator("#btwBasis").inputValue()) === "excl", "btw-keuze staat standaard op excl.");
  ok((await page.locator("#btwWarn").innerText()).trim() === "", "geen btw-waarschuwing bij excl.");
  await page.selectOption("#btwBasis", "incl");
  const btwTekst = await page.locator("#btwWarn").innerText();
  ok(btwTekst.includes("rekent de btw niet uit") && btwTekst.includes("excl. btw"), "waarschuwing bij incl. btw zichtbaar: " + btwTekst);
  ok(JSON.parse(await page.evaluate(k => localStorage.getItem(k), KEY)).tax.btwBasis === "incl", "btw-keuze opgeslagen");
  await page.click('[data-tab="t4"]');
  ok((await page.locator("#btwBox").innerText()).includes("BOI-TVA-CHAMP-10-10-50-20"), "btw-regel met bron in Tab 4");
  const tab4 = await page.locator("#t4").innerText();
  ok(tab4.includes("Je aangifte in je woonstaat is apart nodig") && tab4.includes("art. 3 en 19 A"), "niet-resident-regel in Tab 4");
  await page.click('[data-tab="t7"]');
  const rapport = await page.locator("#report").innerText();
  ok(rapport.includes("para-hôtellerie") && rapport.includes("85.000") && rapport.includes("37.500") && rapport.includes("Service-Public F21746"), "btw-regel in het rapport");
  ok(rapport.includes("Je aangifte in je woonstaat is apart nodig") && rapport.includes("verdrag Nederland-Frankrijk art. 6 en 24 A"), "niet-resident-regel in het rapport");
  const stempelNaam = await page.locator("#reportPeil .peil-stempel").getAttribute("aria-label");
  ok(/^Gecontroleerd tegen Peil, stand \d{1,2} \p{L}+ \d{4}/u.test(stempelNaam || ""), "Peil-stempel: aria-label begint met de zichtbare tekst: " + stempelNaam);
  ok(rapport.includes("Barème inkomsten 2025") && rapport.includes("Schumacker"), "barèmejaar en beperkingen in het rapport");
  await page.selectOption("#btwBasis", "excl").catch(() => {});

  // 3c. Toetsenbordnavigatie tussen tabs (GK-015).
  await page.click('[data-tab="t1"]');
  await page.focus("#tab-t1");
  await page.keyboard.press("ArrowRight");
  ok((await page.getAttribute("#tab-t2", "aria-selected")) === "true" && await page.locator("#t2").isVisible(), "pijl rechts opent Tab 2");
  ok(await page.evaluate(() => document.activeElement.id) === "tab-t2", "focus volgt de selectie");
  ok((await page.getAttribute("#tab-t2", "tabindex")) === "0" && (await page.getAttribute("#tab-t1", "tabindex")) === "-1", "roving tabindex");
  await page.keyboard.press("End");
  ok((await page.getAttribute("#tab-t7", "aria-selected")) === "true" && await page.locator("#t7").isVisible(), "End opent het laatste tab");
  await page.keyboard.press("ArrowRight");
  ok((await page.getAttribute("#tab-t1", "aria-selected")) === "true", "pijl rechts na het laatste tab gaat naar het eerste");
  await page.keyboard.press("ArrowLeft");
  ok((await page.getAttribute("#tab-t7", "aria-selected")) === "true", "pijl links vanaf het eerste gaat naar het laatste");
  await page.keyboard.press("Home");
  ok((await page.getAttribute("#tab-t1", "aria-selected")) === "true" && await page.locator("#t1").isVisible(), "Home opent het eerste tab");
  ok((await page.getAttribute("#dashMetrics", "aria-live")) === "polite" && (await page.getAttribute("#taxResult", "aria-live")) === "polite", "aria-live op dashboard en resultaat");

  // 3d. Klik op een route-knop gaat meteen naar de aanbevolen volgende stap (V5).
  await page.click('[data-tab="t4"]');
  await page.click('[data-journey="operate"]');
  ok(await page.locator("#t1").isVisible() && (await page.getAttribute("#tab-t1", "aria-selected")) === "true", "route-knop zonder profiel gaat naar Tab 1 (profiel)");
  ok((await page.locator("#dashGo").innerText()).includes("profiel"), "knop Ga naar profiel hoort bij de aanbevolen stap");
  const ctx3 = await browser.newContext({ viewport: { width: 1100, height: 900 }, locale: "nl-NL" }); const p3 = await ctx3.newPage(); p3.setDefaultTimeout(5000);
  await p3.route(/^(?!file:)/, r => r.abort());
  await p3.goto(url.href);
  await p3.evaluate(([key, yr]) => localStorage.setItem(key, JSON.stringify({ schema: 2,
    context: { residentie: "fr", sociaal: "fr", activiteit: "meuble_non", start: yr + "-07", adres: "1 rue X", confirmedAddress: "1 rue X", commune: "Y", insee: "75056", dep: "75" },
    project: {}, financials: {}, tax: {}, marketing: {} })), [KEY, YR]);
  await p3.reload();
  await p3.click('[data-tab="t6"]');
  await p3.click('[data-journey="start"]');
  ok(await p3.locator("#t2").isVisible() && (await p3.getAttribute("#tab-t2", "aria-selected")) === "true", "route-knop met bevestigd profiel gaat naar Tab 2 (strategie)");
  await p3.waitForFunction(() => document.getElementById("main").getBoundingClientRect().top < window.innerHeight); // vloeiend scrollen; sinds V8 staat er ook een schema-2-melding boven
  ok(await p3.evaluate(() => { const r = document.getElementById("main").getBoundingClientRect(); return r.top < window.innerHeight; }), "hoofdgebied (#main) is in beeld");
  await p3.click('[data-tab="t6"]');
  await p3.click('[data-journey="explore"]');
  ok(await p3.locator("#t2").isVisible(), "route-knop Ik overweeg gaat ook naar de volgende stap (Tab 2)");
  await ctx3.close();

  // 3e. V7: fiscale poort in de echte browser; klok vastgezet op 15 juni 2026 (parameterjaar 2026), volledig bevestigd profiel met régime réel en omzet 20.000.
  {
    const c7 = await browser.newContext({ viewport: { width: 1100, height: 900 }, locale: "nl-NL" }); const p7 = await c7.newPage(); p7.setDefaultTimeout(5000);
    await p7.clock.install({ time: new Date("2026-06-15T10:00:00Z") });
    await p7.route(/^(?!file:)/, r => r.abort());
    await p7.goto(url.href);
    const seed = (over = {}) => ({ schema: 2,
      context: Object.assign({ residentie: "fr", sociaal: "fr", activiteit: "meuble_classe", start: "2024-12", adres: "1 rue X", confirmedAddress: "1 rue X", commune: "Y", insee: "75056", dep: "75" }, over.context),
      project: { confirmed: "yes", unitCount: 1, pax: 4, eigenGebruik: 0 },
      financials: { confirmed: "yes" },
      tax: Object.assign({ omzetBron: "manual", omzet: 20000, kanaalKosten: 0, regime: "reel", startjaar: "nee", btwBasis: "excl" }, over.tax),
      marketing: {} });
    const laad = async (over) => { await p7.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [KEY, seed(over)]); await p7.reload(); await p7.click('[data-tab="t4"]'); };
    // Uitgangspunt: bedrag zichtbaar.
    await laad();
    let tx = await p7.locator("#taxResult").innerText();
    ok(tx.includes("20.000") && !tx.includes("Niet vastgesteld"), "uitgangspunt: belastbare basis als bedrag: " + tx.replace(/\n/g, " ").slice(-200));
    // Scenario 1: tegenstrijdige startjaarinstelling (start 2024-12 met 'na') en prognosejaar (start 2027-03 met 'start').
    await p7.selectOption("#startjaar", "na");
    tx = await p7.locator("#taxResult").innerText();
    ok(tx.includes("Niet vastgesteld") && tx.includes("Tegenstrijdige startjaarinstelling: los dit op in Tab 4"), "tegenstrijdig startjaar: Niet vastgesteld met melding");
    ok(await p7.locator("#taxResult .alert.danger").first().isVisible() && (await p7.locator("#startjaar").inputValue()) === "na", "melding is rood zichtbaar en het veld is niet gewijzigd");
    await laad({ context: { start: "2027-03" }, tax: { startjaar: "start" } });
    tx = await p7.locator("#taxResult").innerText();
    ok(tx.includes("Prognose voor 2027; de fiscale parameters in deze tool gelden voor inkomsten 2026") && tx.includes("Niet vastgesteld"), "exploitatiejaar 2027: fiscaal Niet vastgesteld");
    await p7.click('[data-tab="t7"]');
    ok((await p7.locator("#reportKPIs").innerText()).includes("Niet vastgesteld"), "rapport: belastbare basis Niet vastgesteld bij prognosejaar");
    // Scenario 2: btw incl.
    await laad();
    await p7.click('[data-tab="t5"]');
    await p7.selectOption("#btwBasis", "incl");
    await p7.click('[data-tab="t4"]');
    tx = await p7.locator("#taxResult").innerText();
    ok(tx.includes("Niet vastgesteld") && tx.includes("Omzet incl. btw is niet omgerekend naar omzet excl. btw: voer prijzen excl. btw in en kies excl. btw"), "btw incl.: Niet vastgesteld met melding");
    ok((await p7.locator("#taxResult tr", { hasText: "Belastbare basis (gekozen)" }).innerText()).includes("Niet vastgesteld"), "belastbare basis: Niet vastgesteld, geen bedrag");
    await p7.click('[data-tab="t5"]');
    await p7.selectOption("#btwBasis", "excl");
    await p7.click('[data-tab="t4"]');
    ok(!(await p7.locator("#taxResult").innerText()).includes("Niet vastgesteld"), "btw excl.: weer een bedrag");
    // Scenario 3: ontbrekende locatie, en onzekere micro-toegang.
    await laad({ context: { confirmedAddress: "" } });
    tx = await p7.locator("#taxResult").innerText();
    ok(tx.includes("Niet vastgesteld") && tx.includes("locatie"), "locatie ontbreekt: Niet vastgesteld");
    await p7.click('[data-tab="t7"]');
    ok((await p7.locator("#reportKPIs").innerText()).includes("Niet vastgesteld"), "rapport: Niet vastgesteld zonder locatie");
    await laad({ tax: { regime: "micro" } });
    tx = await p7.locator("#taxResult").innerText();
    ok(tx.includes("Niet vastgesteld: micro-toegang niet bepaald"), "micro-toegang onzeker: Niet vastgesteld: micro-toegang niet bepaald");
    await laad({ tax: { regime: "reel" } });
    ok(!(await p7.locator("#taxResult").innerText()).includes("Niet vastgesteld"), "expliciet réel zonder micro-toegang: bedrag");
    await c7.close();
  }

  // 3f. V8 (WP1): keuzehulp A (type activiteit) en B (classificatie) op desktop en mobiel, met toetsenbord, status en doorgifte alleen op klik.
  for (const [w, h] of [[1280, 900], [390, 800]]) {
    const cx = await browser.newContext({ viewport: { width: w, height: h }, locale: "nl-NL" }); const px = await cx.newPage(); px.setDefaultTimeout(5000);
    const errx = []; px.on("pageerror", e => errx.push(String(e)));
    await px.route(/^(?!file:)/, r => r.abort());
    await px.goto(url.href);
    const tag = " (" + w + " px)";
    const focusKey = () => px.evaluate(() => document.activeElement && document.activeElement.getAttribute("data-hulp-focus"));
    ok(await px.locator("#soort").isVisible() && !(await px.locator("#classificatieBlok").isVisible()), "type activiteit zichtbaar, classificatie nog verborgen" + tag);
    ok((await px.locator("#statusSoort").innerText()).includes("Nog onbekend"), "leeg type activiteit: statuslabel Nog onbekend als tekst" + tag);
    ok(await px.locator("#hulp-a details").count() === 1 && !(await px.locator("#hulp-a details").evaluate(d => d.open)), "Help mij kiezen is native details en standaard dicht" + tag);
    // Toetsenbord: summary focussen, Enter opent, Tab naar het eerste keuzerondje, Spatie kiest.
    await px.focus("#hulp-a summary");
    await px.keyboard.press("Enter");
    ok(await px.locator("#hulp-a details").evaluate(d => d.open), "Enter opent de keuzehulp" + tag);
    await px.keyboard.press("Tab");
    ok((await focusKey()) === "a.q1.ja", "Tab gaat naar het eerste keuzerondje" + tag);
    await px.keyboard.press("Space");
    ok(await px.locator('[data-hulp-focus="a.q1.ja"]').isChecked() && (await focusKey()) === "a.q1.ja", "Spatie kiest Ja en de focus blijft staan na het herschrijven" + tag);
    await px.keyboard.press("ArrowDown");
    ok((await focusKey()) === "a.q1.nee" && await px.locator('[data-hulp-focus="a.q1.nee"]').isChecked(), "pijl omlaag kiest Nee, focus blijft in de groep" + tag);
    ok(await px.locator("#hulp-a details").evaluate(d => d.open), "de keuzehulp blijft open na het antwoorden" + tag);
    ok(await px.locator("#hulp-a fieldset").count() === 2 && await px.locator("#hulp-a fieldset legend").count() === 2, "elke vraag is een fieldset met legend (Nee toont de vraag over het hoofdverblijf)" + tag);
    await px.keyboard.press("ArrowUp");
    await px.check('[data-hulp-focus="a.q2.ja"]');
    await px.check('[data-hulp-focus="a.q3.ja"]');
    const uk = px.locator("#hulp-a-uitkomst");
    ok((await uk.getAttribute("role")) === "status" && (await uk.getAttribute("aria-live")) === "polite", "uitkomst staat in een role=status vlak" + tag);
    const ukTekst = await uk.innerText();
    ok(ukTekst.includes("Chambre d’hôtes") && ukTekst.includes("Door gebruiker bevestigd"), "uitkomst met statuslabel als tekst: " + ukTekst.replace(/\n/g, " ").slice(0, 80) + tag);
    ok((await px.locator("#soort").inputValue()) === "", "antwoorden vullen het veld niet in zonder klik" + tag);
    // Grootte van de aanraakdoelen en geen horizontale scroll.
    const maten = await px.evaluate(() => ({ btn: document.querySelector('#hulp-a-uitkomst [data-hulp-act="neem"]').getBoundingClientRect().height, opt: document.querySelector("#hulp-a .opt").getBoundingClientRect().height, sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
    ok(maten.btn >= 44 && maten.opt >= 44, "knoppen en keuzerondjes minstens 44 px hoog: " + Math.round(maten.btn) + " en " + Math.round(maten.opt) + tag);
    ok(maten.sw <= maten.iw, "geen horizontale scroll: " + maten.sw + " <= " + maten.iw + tag);
    // Doorgifte op klik: veld ingevuld, focus naar het veld.
    await px.click('#hulp-a-uitkomst [data-hulp-act="neem"]');
    ok((await px.locator("#soort").inputValue()) === "cdh" && (await px.evaluate(() => document.activeElement.id)) === "soort", "Neem over vult Type activiteit in en zet de focus op het veld" + tag);
    ok((await px.locator("#statusSoort").innerText()).includes("Door gebruiker bevestigd"), "statuslabel naast het veld na doorgifte" + tag);
    ok((await uk.innerText()).includes("komt overeen"), "uitkomst meldt dat het veld overeenkomt" + tag);
    // Veld handmatig afwijkend: geen overschrijving, wel melding.
    await px.selectOption("#soort", "own_home");
    ok((await uk.innerText()).includes("Je veld wijkt af van dit antwoord") && (await px.locator("#soort").inputValue()) === "own_home", "afwijkend veld wordt gemeld en niet overschreven" + tag);
    // Wis mijn antwoorden: antwoorden weg, veld blijft, focus op de samenvatting.
    await px.click('#hulp-a-uitkomst [data-hulp-act="wis"]');
    ok(await px.locator("#hulp-a input:checked").count() === 0 && (await px.locator("#soort").inputValue()) === "own_home", "Wis mijn antwoorden wist alleen de antwoorden" + tag);
    ok(await px.evaluate(() => document.activeElement.tagName) === "SUMMARY", "na Wis staat de focus op de samenvatting" + tag);
    ok((await uk.innerText()).trim() === "", "uitkomstvlak is leeg zonder antwoorden" + tag);
    // Hulp B: alleen bij meublé.
    await px.selectOption("#soort", "meuble");
    ok(await px.locator("#classificatieBlok").isVisible() && await px.locator("#hulp-b details").count() === 1, "classificatie en hulp B verschijnen bij meublé" + tag);
    ok(!(await px.locator("#hulp-b details").evaluate(d => d.open)), "hulp B standaard dicht" + tag);
    await px.focus("#hulp-b summary"); await px.keyboard.press("Enter");
    await px.keyboard.press("Tab"); ok((await focusKey()) === "b.q1.besluit", "Tab naar het eerste keuzerondje van B" + tag);
    await px.check('[data-hulp-focus="b.q1.aangevraagd"]');
    const bk = px.locator("#hulp-b-uitkomst"), bt = await bk.innerText();
    ok(bt.includes("Voorgenomen") && bt.includes("telt niet mee") && bt.includes("Niet geclassificeerd") && bt.includes("niet in de berekening"), "B: voorgenomen met vergelijking, niet in de berekening: " + bt.replace(/\n/g, " ").slice(0, 100) + tag);
    ok((await px.locator("#classificatie").inputValue()) === "", "B vult de classificatie niet in zonder klik" + tag);
    ok((await px.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)), "geen horizontale scroll met de vergelijking" + tag);
    await px.click('#hulp-b-uitkomst [data-hulp-act="neem"]');
    ok((await px.locator("#classificatie").inputValue()) === "voorgenomen" && (await px.locator("#statusClassificatie").innerText()).includes("Voorgenomen"), "Neem over zet de classificatie op Voorgenomen met label" + tag);
    ok((await px.locator("#activiteitAfgeleid").innerText()).includes("Meublé non classé"), "de tool rekent met niet geclassificeerd bij voorgenomen" + tag);
    // Persistentie: schema 3 met antwoorden en status; herladen houdt ze vast.
    const bewaard = JSON.parse(await px.evaluate(k => localStorage.getItem(k), KEY));
    ok(bewaard.schema === 3 && bewaard.context.soort === "meuble" && bewaard.context.classificatie === "voorgenomen" && bewaard.context.activiteit === "meuble_non" && bewaard.hulp.status["context.classificatie"] === "voorgenomen" && bewaard.hulp.antw["b.q1"] === "aangevraagd", "opgeslagen toestand: schema 3, soort, classificatie, status en antwoord" + tag);
    await px.reload();
    ok((await px.locator("#classificatie").inputValue()) === "voorgenomen" && await px.locator('#hulp-b [data-hulp-focus="b.q1.aangevraagd"]').count() === 1, "na herladen staan veld en vraag er nog" + tag);
    await px.locator("#hulp-b summary").click();
    ok(await px.locator('#hulp-b [data-hulp-focus="b.q1.aangevraagd"]').isChecked(), "gekozen antwoord is na herladen nog gekozen" + tag);
    ok(errx.length === 0, "geen scriptfouten in de keuzehulp" + tag + ": " + errx.join("; "));
    await cx.close();
  }
  // Schema-2-gegevens: één melding, classificatie als aanname, activiteit ongewijzigd.
  {
    const cm = await browser.newContext({ viewport: { width: 390, height: 800 }, locale: "nl-NL" }); const pm = await cm.newPage(); pm.setDefaultTimeout(5000);
    await pm.route(/^(?!file:)/, r => r.abort());
    await pm.goto(url.href);
    await pm.evaluate(([key]) => localStorage.setItem(key, JSON.stringify({ schema: 2,
      context: { residentie: "fr", sociaal: "fr", activiteit: "meuble_classe", start: "2024-12", adres: "1 rue X", confirmedAddress: "1 rue X", commune: "Y", insee: "75056", dep: "75" },
      project: {}, financials: { opexEnergie: 900 }, tax: {}, marketing: {} })), [KEY]);
    await pm.reload();
    ok((await pm.locator("#storeNotice").innerText()).includes("Er zijn keuzehulpen toegevoegd; controleer classificatie en kostenposten"), "schema 2: lichte melding over de keuzehulpen");
    ok((await pm.locator("#soort").inputValue()) === "meuble" && (await pm.locator("#classificatie").inputValue()) === "geclassificeerd" && (await pm.locator("#statusClassificatie").innerText()).includes("Aanname"), "schema 2: meublé geclassificeerd, status Aanname");
    ok((await pm.locator("#activiteitAfgeleid").innerText()).includes("Meublé classé"), "schema 2: de tool rekent nog met meublé classé");
    await pm.reload();
    ok(!(await pm.locator("#storeNotice").isVisible()), "melding komt eenmalig");
    await cm.close();
  }

  // 3g. V9 (WP2): keuzehulp C (residentie), D (sociaal stelsel) en D2 (sociaal regime) op desktop en mobiel: toetsenbord, Niet vastgesteld, doorgifte alleen op klik.
  for (const [w, h] of [[1280, 900], [390, 800]]) {
    const cx = await browser.newContext({ viewport: { width: w, height: h }, locale: "nl-NL" }); const px = await cx.newPage(); px.setDefaultTimeout(5000);
    const errx = []; px.on("pageerror", e => errx.push(String(e)));
    await px.route(/^(?!file:)/, r => r.abort());
    await px.goto(url.href);
    const tag = " (" + w + " px)";
    const focusKey = () => px.evaluate(() => document.activeElement && document.activeElement.getAttribute("data-hulp-focus"));
    const geenScroll = async m => ok(await px.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "geen horizontale scroll: " + m + tag);
    ok(await px.locator('#residentie option[value="unknown"]').count() === 1, "residentie kent de keuze Niet vastgesteld" + tag);
    for (const id of ["c", "d"]) ok(await px.locator("#hulp-" + id + " details").count() === 1 && !(await px.locator("#hulp-" + id + " details").evaluate(d => d.open)), "hulp " + id + " is native details en standaard dicht" + tag);
    for (const id of ["hulp-c-uitkomst", "hulp-d-uitkomst", "hulp-d2-uitkomst"]) ok((await px.locator("#" + id).getAttribute("role")) === "status" && (await px.locator("#" + id).getAttribute("aria-live")) === "polite", id + " is een role=status vlak" + tag);
    // Hulp C met het toetsenbord.
    await px.focus("#hulp-c summary"); await px.keyboard.press("Enter");
    ok(await px.locator("#hulp-c details").evaluate(d => d.open), "Enter opent hulp C" + tag);
    await px.keyboard.press("Tab");
    ok((await focusKey()) === "c.q1.ja", "Tab gaat naar het eerste keuzerondje van C" + tag);
    await px.keyboard.press("Space");
    ok(await px.locator('[data-hulp-focus="c.q1.ja"]').isChecked() && (await focusKey()) === "c.q1.ja", "Spatie kiest Ja en de focus blijft staan" + tag);
    await px.keyboard.press("ArrowDown");
    ok((await focusKey()) === "c.q1.nee" && await px.locator('[data-hulp-focus="c.q1.nee"]').isChecked(), "pijl omlaag kiest Nee, focus blijft staan" + tag);
    ok(await px.locator("#hulp-c fieldset").count() === 4 && await px.locator("#hulp-c fieldset legend").count() === 4, "Nee op foyer toont de vraag over het verblijf: vier vragen met legend" + tag);
    await px.check('[data-hulp-focus="c.q1.weet_niet"]');
    const ck = px.locator("#hulp-c-uitkomst"); let ct = await ck.innerText();
    ok(ct.includes("Niet vastgesteld") && ct.includes("geen gunstige aanname") && !/€\s?\d/.test(ct), "Weet ik niet: Niet vastgesteld, geen voorstel, geen bedragen: " + ct.replace(/\n/g, " ").slice(0, 90) + tag);
    ok((await px.locator("#residentie").inputValue()) === "", "antwoorden vullen de residentie niet in zonder klik" + tag);
    const maten = await px.evaluate(() => ({ btn: document.querySelector('#hulp-c-uitkomst [data-hulp-act="neem"]').getBoundingClientRect().height, opt: document.querySelector("#hulp-c .opt").getBoundingClientRect().height }));
    ok(maten.btn >= 44 && maten.opt >= 44, "knoppen en keuzerondjes minstens 44 px hoog" + tag);
    await geenScroll("hulp C");
    await px.click('#hulp-c-uitkomst [data-hulp-act="neem"]');
    ok((await px.locator("#residentie").inputValue()) === "unknown" && (await px.evaluate(() => document.activeElement.id)) === "residentie", "Neem over zet residentie op Niet vastgesteld en de focus op het veld" + tag);
    ok((await px.locator("#statusResidentie").innerText()).includes("Nog onbekend"), "statuslabel Nog onbekend naast residentie" + tag);
    // Doorgifte non: Voorlopige inschatting met aanname.
    for (const q of ["c.q1.nee", "c.q2.nee", "c.q3.nee", "c.q4.nee"]) await px.check('[data-hulp-focus="' + q + '"]');
    ct = await ck.innerText();
    ok(ct.includes("Voorlopige inschatting: niet-resident") && ct.includes("Aanname"), "geen Frans criterium: voorlopige inschatting niet-resident, label Aanname" + tag);
    ok((await px.locator("#residentie").inputValue()) === "unknown", "residentie blijft Niet vastgesteld tot de klik" + tag);
    await px.click('#hulp-c-uitkomst [data-hulp-act="neem"]');
    ok((await px.locator("#residentie").inputValue()) === "non" && (await px.locator("#statusResidentie").innerText()).includes("Aanname"), "na klik: Niet-resident met label Aanname" + tag);
    // Hulp D met het toetsenbord.
    await px.focus("#hulp-d summary"); await px.keyboard.press("Enter"); await px.keyboard.press("Tab");
    ok((await focusKey()) === "d.q1.fr", "Tab naar het eerste keuzerondje van D" + tag);
    for (const q of ["d.q1.fr", "d.q2.geen", "d.q3.nee", "d.q5.fr"]) await px.check('[data-hulp-focus="' + q + '"]');
    const dk = px.locator("#hulp-d-uitkomst"), dt = await dk.innerText();
    ok(dt.includes("Voorlopige inschatting: Frans stelsel") && dt.includes("1. Bestaande verzekering") && dt.includes("2. Mogelijke verzekeringsplicht") && dt.includes("nog te verifiëren"), "D: voorlopig, twee onderdelen, EU-regels nog te verifiëren: " + dt.replace(/\n/g, " ").slice(0, 100) + tag);
    ok((await px.locator("#sociaal").inputValue()) === "", "D vult het sociaal stelsel niet in zonder klik" + tag);
    await geenScroll("hulp D");
    await px.click('#hulp-d-uitkomst [data-hulp-act="neem"]');
    ok((await px.locator("#sociaal").inputValue()) === "fr" && (await px.locator("#statusSociaal").innerText()).includes("Aanname"), "na klik: sociaal stelsel Frans met label Aanname" + tag);
    // Niet vastgesteld in de rest van de tool: contextkaart en Tab 4.
    await px.selectOption("#residentie", "unknown");
    await px.selectOption("#soort", "cdh"); await px.fill("#start", "2025-03");
    const kaart = await px.locator("#contextCard").innerText();
    ok(kaart.includes("Residentie: Niet vastgesteld") && kaart.includes("geen belasting- of sociale bedragen"), "contextkaart: residentie Niet vastgesteld met waarschuwing" + tag);
    await px.click('[data-tab="t4"]');
    const t4 = await px.locator("#taxResult").innerText();
    ok(t4.includes("Niet vastgesteld") && t4.includes("fiscale residentie is niet vastgesteld"), "Tab 4: Niet vastgesteld met reden residentie" + tag);
    // D2 in Tab 4.
    ok(await px.locator("#hulp-d2 details").count() === 1, "hulp D2 staat in Tab 4" + tag);
    await px.focus("#hulp-d2 summary"); await px.keyboard.press("Enter"); await px.keyboard.press("Tab");
    ok((await focusKey()) === "d2.q1.ja", "Tab naar het eerste keuzerondje van D2" + tag);
    await px.keyboard.press("Space");
    const d2t = await px.locator("#hulp-d2-uitkomst").innerText();
    ok(d2t.includes("Niet vastgesteld") && d2t.includes("profiel"), "D2 met onvolledig profiel: Niet vastgesteld, eerst het profiel afronden" + tag);
    ok((await px.locator("#socialMode").inputValue()) === "", "D2 vult het sociaal regime niet in zonder klik" + tag);
    await geenScroll("hulp D2");
    ok(errx.length === 0, "geen scriptfouten in de keuzehulpen C en D" + tag + ": " + errx.join("; "));
    await cx.close();
  }

  // 3h. V10 (WP3 en WP4): keuzehulp E (LMNP of LMP), kostenchecklist en regimevergelijking op desktop en mobiel.
  for (const [w, h] of [[1280, 900], [390, 800]]) {
    const cx = await browser.newContext({ viewport: { width: w, height: h }, locale: "nl-NL" }); const px = await cx.newPage(); px.setDefaultTimeout(5000);
    const errx = []; px.on("pageerror", e => errx.push(String(e)));
    await px.route(/^(?!file:)/, r => r.abort());
    await px.goto(url.href);
    const tag = " (" + w + " px)";
    const focusKey = () => px.evaluate(() => document.activeElement && document.activeElement.getAttribute("data-hulp-focus"));
    const geenScroll = async m => ok(await px.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "geen horizontale scroll: " + m + tag);
    // Kostenchecklist in Tab 3.
    await px.click('[data-tab="t2"]'); await px.fill("#unitCount", "3");
    await px.click('[data-tab="t3"]');
    ok(await px.locator("#opexSt-opexEnergie option").count() === 4 && await px.locator("#opexSt-opexAdmin").isVisible(), "elke kostenpost heeft een status met vier keuzes" + tag);
    ok(await px.locator("#opexBs-opexEnergie").isVisible(), "bij meer dan een eenheid is de keuze totaal of per eenheid zichtbaar" + tag);
    await px.fill("#opexEnergie", "1000");
    ok((await px.locator("#opexSt-opexEnergie").inputValue()) === "ingevuld", "een bedrag zet de status op ingevuld" + tag);
    await px.selectOption("#opexBs-opexEnergie", "per_eenheid");
    let os = await px.locator("#opexSummary").innerText();
    ok(os.includes("3.000") && os.includes("Eén keer vermenigvuldigd met 3 eenheden"), "per eenheid: 1.000 x 3 = 3.000, één keer vermenigvuldigd: " + os.replace(/\n/g, " ").slice(0, 120) + tag);
    ok(os.toLowerCase().includes("onvolledig"), "lege posten zonder keuze: totaal is onvolledig" + tag);
    for (const k of ["Internet", "Verz", "Schoon", "Onderhoud", "Admin", "CFE", "Overig"]) await px.selectOption("#opexSt-opex" + k, "nvt");
    await px.selectOption("#opexSt-opexOverig", "nul");
    os = await px.locator("#opexSummary").innerText();
    ok(!os.toLowerCase().includes("onvolledig") && os.includes("3.000"), "Niet van toepassing en Werkelijk nul: geen onvolledig-melding" + tag);
    await px.selectOption("#opexSt-opexAdmin", "onbekend");
    ok((await px.locator("#opexSummary").innerText()).toLowerCase().includes("onvolledig"), "Dat weet ik nog niet maakt het totaal weer onvolledig" + tag);
    ok(await px.locator("#opexHint-opexAdmin").innerText() !== "", "contextafhankelijke aanwijzing bij de post accountant" + tag);
    await geenScroll("Tab 3");
    // Hulp E in Tab 4 met het toetsenbord.
    await px.click('[data-tab="t4"]');
    ok(await px.locator("#hulp-e details").count() === 1 && !(await px.locator("#hulp-e details").evaluate(d => d.open)), "hulp E is native details en standaard dicht" + tag);
    ok((await px.locator("#hulp-e-uitkomst").getAttribute("role")) === "status" && (await px.locator("#hulp-e-uitkomst").getAttribute("aria-live")) === "polite", "uitkomst van E is een role=status met aria-live" + tag);
    await px.focus("#hulp-e summary"); await px.keyboard.press("Enter"); await px.keyboard.press("Tab");
    ok((await focusKey()) === "e.q1.ja", "Tab gaat naar het eerste keuzerondje van E" + tag);
    await px.keyboard.press("Space");
    ok(await px.locator('[data-hulp-focus="e.q1.ja"]').isChecked() && (await focusKey()) === "e.q1.ja", "Spatie kiest Ja en de focus blijft staan" + tag);
    let et = await px.locator("#hulp-e-uitkomst").innerText();
    ok(et.includes("Niet vastgesteld") && et.includes("Wat ontbreekt") && !/\bLMP\b.*Voorlopige/.test(et), "onvolledig profiel: Niet vastgesteld met wat ontbreekt, geen status: " + et.replace(/\n/g, " ").slice(0, 100) + tag);
    ok((await px.locator("#verhuurStatus").inputValue()) === "lmnp", "E wijzigt de verhuurstatus niet zonder klik" + tag);
    await px.check('[data-hulp-focus="e.q1.weet_niet"]');
    et = await px.locator("#hulp-e-uitkomst").innerText();
    ok(et.includes("geen gunstige aanname") && !(await px.locator('#hulp-e-uitkomst [data-hulp-act="neem"]').count()), "Weet ik niet: geen voorstel en geen Neem over" + tag);
    const maat = await px.evaluate(() => document.querySelector("#hulp-e .opt").getBoundingClientRect().height);
    ok(maat >= 44, "keuzerondjes van E minstens 44 px hoog" + tag);
    await geenScroll("hulp E");
    // Regimevergelijking.
    ok(await px.locator("#regimeVergelijking table").count() === 1, "regimevergelijking staat in Tab 4" + tag);
    const rv = await px.locator("#regimeVergelijking").innerText();
    ok(rv.includes("Kanttekeningen") && rv.includes("geen advies") && !rv.toLowerCase().includes("lager is beter"), "vergelijking met kanttekeningen, zonder oordeel" + tag);
    ok(await px.locator("#hulp-f details").count() === 1, "hulp F staat bij het regime" + tag);
    await geenScroll("regimevergelijking");
    ok(errx.length === 0, "geen scriptfouten in WP3 en WP4" + tag + ": " + errx.join("; "));
    await cx.close();
  }

  // 3i. V11 (WP5): controlelijsten ZFRR en btw, bron van prijs- en bezettingsaanname, afschrijving en financiering op desktop en mobiel.
  for (const [w, h] of [[1280, 900], [390, 800]]) {
    const cx = await browser.newContext({ viewport: { width: w, height: h }, locale: "nl-NL" }); const px = await cx.newPage(); px.setDefaultTimeout(5000);
    const errx = []; px.on("pageerror", e => errx.push(String(e)));
    await px.route(/^(?!file:)/, r => r.abort());
    await px.goto(url.href);
    const tag = " (" + w + " px)";
    const focusKey = () => px.evaluate(() => document.activeElement && document.activeElement.getAttribute("data-hulp-focus"));
    const geenScroll = async m => ok(await px.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "geen horizontale scroll: " + m + tag);
    const uit = async id => (await px.locator("#" + id).innerText()).replace(/\n/g, " ");
    // ZFRR-controlelijst in Tab 4.
    await px.click('[data-tab="t4"]');
    ok(await px.locator("#hulp-zfrr details").count() === 1 && !(await px.locator("#hulp-zfrr details").evaluate(d => d.open)), "ZFRR-lijst is native details en standaard dicht" + tag);
    ok((await px.locator("#hulp-zfrr-uitkomst").getAttribute("role")) === "status" && (await px.locator("#hulp-zfrr-uitkomst").getAttribute("aria-live")) === "polite", "uitkomst van de ZFRR-lijst is role=status met aria-live" + tag);
    await px.focus("#hulp-zfrr summary"); await px.keyboard.press("Enter"); await px.keyboard.press("Tab");
    ok((await focusKey()) === "zfrr.z1.ja", "Tab gaat naar het eerste keuzerondje van de ZFRR-lijst" + tag);
    const lijst = await px.locator("#hulp-zfrr").innerText();
    ok(lijst.includes("Waarom:") && lijst.includes("Zo controleer je dit:") && lijst.includes("Bron:") && lijst.includes("minder dan 11 werknemers") && lijst.includes("gelezen 4 december 2026"), "per voorwaarde waarom, controle en bron met datum; getal via token" + tag);
    ok(await px.locator("#hulp-zfrr fieldset").count() === 8 && await px.locator("#hulp-zfrr legend").count() === 8, "acht voorwaarden, elk een fieldset met legend" + tag);
    await px.keyboard.press("Space");
    ok(await px.locator('[data-hulp-focus="zfrr.z1.ja"]').isChecked() && (await focusKey()) === "zfrr.z1.ja", "Spatie kiest Ja en de focus blijft staan" + tag);
    await px.check('[data-hulp-focus="zfrr.z2.nee"]');
    let zt = await uit("hulp-zfrr-uitkomst");
    ok(zt.includes("geen ZFRR-vrijstelling") && zt.includes("Wat de tool nu toepast"), "een Nee zet ZFRR uit: " + zt.slice(0, 80) + tag);
    ok((await px.locator("#zfrrVoorwaarden").inputValue()) === "unknown", "de lijst wijzigt het veld niet zonder klik" + tag);
    await px.click('#hulp-zfrr-uitkomst [data-hulp-act="neem"]');
    ok((await px.locator("#zfrrVoorwaarden").inputValue()) === "no" && (await px.locator("label[for=zfrrVoorwaarden]").innerText()).includes("Door gebruiker bevestigd"), "Neem over zet Nee met statuslabel" + tag);
    await px.check('[data-hulp-focus="zfrr.z2.weet_niet"]');
    zt = await uit("hulp-zfrr-uitkomst");
    ok(zt.includes("past de tool de vrijstelling niet toe") && zt.includes("rescrit"), "Weet ik niet: geen vrijstelling, verwijzing naar rescrit" + tag);
    await px.click('#hulp-zfrr-uitkomst [data-hulp-act="neem"]');
    ok((await px.locator("#zfrrVoorwaarden").inputValue()) === "unknown" && (await px.locator("label[for=zfrrVoorwaarden]").innerText()).includes("Nog onbekend"), "Weet ik niet neemt unknown over, status Nog onbekend" + tag);
    const zmaat = await px.evaluate(() => document.querySelector("#hulp-zfrr .opt").getBoundingClientRect().height);
    ok(zmaat >= 44, "keuzerondjes van de ZFRR-lijst minstens 44 px hoog" + tag);
    await geenScroll("ZFRR-lijst");
    // Afschrijving en financiering (Tab 4).
    ok((await px.locator("label[for=depPct]").innerText()).includes("Nog onbekend"), "afschrijvingsveld is Nog onbekend zolang niets is ingevuld" + tag);
    ok(await px.locator("#hulp-afschr details").count() === 1 && !(await px.locator("#hulp-afschr details").evaluate(d => d.open)), "afschrijvinguitleg is native details en standaard dicht" + tag);
    await px.click("#hulp-afschr summary");
    const at = await px.locator("#hulp-afschr").innerText();
    ok(at.includes("Fiscale winst of cashflow") && at.includes("Rente en aflossing") && !at.includes("%"), "uitleg zonder percentage" + tag);
    await px.check('[data-hulp-focus="afschr.q2.weet_niet"]');
    ok((await uit("hulp-afschr-uitkomst")).includes("geen percentage in") || (await uit("hulp-afschr-uitkomst")).includes("vult geen percentage in"), "ontbrekend plan: de tool vult geen percentage in" + tag);
    ok(!(await px.locator('#hulp-afschr-uitkomst [data-hulp-act="neem"]').count()) && (await px.locator("#depPct").inputValue()) === "0", "geen Neem over en depPct blijft 0" + tag);
    await geenScroll("afschrijving");
    // Tab 5: btw, bron van prijs en bezetting.
    await px.click('[data-tab="t5"]');
    await px.click("#hulp-btw summary");
    ok(await px.locator("#hulp-btw fieldset").count() >= 1, "btw-lijst heeft een vraag" + tag);
    await px.check('[data-hulp-focus="btw.q1.weet_niet"]');
    ok((await uit("hulp-btw-uitkomst")).includes("prijsbasis onbekend"), "btw Weet ik niet: Niet vastgesteld" + tag);
    await px.check('[data-hulp-focus="btw.q1.excl"]');
    ok(await px.locator("#hulp-btw fieldset").count() === 3, "bij exclusief btw verschijnen de twee vragen over para-hôtellerie" + tag);
    const bt = await px.locator("#hulp-btw").innerText();
    ok(bt.includes("85.000 euro") && bt.includes("93.500 euro") && bt.includes("37.500 euro") && bt.includes("eigen controle"), "franchise logies en diensten via token, met vermelding eigen controle" + tag);
    await px.check('[data-hulp-focus="btw.q1.incl"]');
    await px.click('#hulp-btw-uitkomst [data-hulp-act="neem"]');
    ok((await px.locator("#btwBasis").inputValue()) === "incl", "btw: Neem over zet incl" + tag);
    await px.selectOption("#btwBasis", "excl");
    ok((await px.locator("label[for=prijsBron]").innerText()).includes("Nog onbekend") && (await px.locator("#mktResult").innerText()).includes("Bron van de prijsaanname"), "prijsbron is Nog onbekend en staat in het resultaat" + tag);
    await px.selectOption("#prijsBron", "aanname");
    ok((await px.locator("label[for=prijsBron]").innerText()).includes("Aanname"), "bron Aanname krijgt het label Aanname" + tag);
    await px.selectOption("#prijsBron", "eigen_historie");
    ok((await px.locator("label[for=prijsBron]").innerText()).includes("Door gebruiker bevestigd"), "bron Eigen ervaring: Door gebruiker bevestigd" + tag);
    await px.fill("#prijsNotitie", "Boekingen 2025 <b>x</b>");
    await px.click("#hulp-bezetting summary");
    await px.check('[data-hulp-focus="bezetting.q1.vergelijking"]');
    await px.click('#hulp-bezetting-uitkomst [data-hulp-act="neem"]');
    ok((await px.locator("#bezettingBron").inputValue()) === "vergelijking" && (await px.locator("label[for=bezettingBron]").innerText()).includes("Door gebruiker bevestigd"), "bezettingsbron via de hulp overgenomen" + tag);
    const mt = await uit("mktResult");
    ok(mt.includes("Boekingen 2025 <b>x</b>") && await px.locator("#mktResult b", { hasText: "x" }).count() === 0, "notitie wordt als tekst getoond, niet als html" + tag);
    const prijsTxt = await px.locator("#hulp-prijs").innerText() + await px.locator("#hulp-bezetting").innerText();
    ok(!/\d/.test(prijsTxt.replace(/Tab \d/g, "").replace(/gelezen \d+ \w+ \d{4}/g, "").replace(/F\d{5}|vérifié \d+-\d+-\d{4}|\d{4}/g, "")), "geen enkel cijfer in de uitleg over prijs en bezetting" + tag);
    await geenScroll("Tab 5");
    await px.reload();
    const saved = await px.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY);
    ok(saved.marketing.prijsBron === "eigen_historie" && saved.marketing.bezettingBron === "vergelijking" && saved.hulp.notitie["marketing.prijsBron"] === "Boekingen 2025 <b>x</b>" && saved.hulp.antw["bezetting.q1"] === "vergelijking", "bronnen, notitie en antwoord opgeslagen" + tag);
    await px.click('[data-tab="t5"]');
    ok((await px.locator("#prijsBron").inputValue()) === "eigen_historie" && (await px.locator("#prijsNotitie").inputValue()) === "Boekingen 2025 <b>x</b>", "bron en notitie staan na herladen weer in het veld" + tag);
    ok(errx.length === 0, "geen scriptfouten in WP5" + tag + ": " + errx.join("; "));
    await cx.close();
  }

  // 4. localStorage met XSS-payload en schema ontbreekt (V1).
  const ctx2 = await browser.newContext(); const p2 = await ctx2.newPage(); p2.setDefaultTimeout(5000);
  const errors2 = [];
  p2.on("pageerror", e => errors2.push(String(e)));
  await p2.route(/^(?!file:)/, r => r.abort());
  await p2.goto(url.href);
  const x = '<img src=x onerror="window.__xss=1">';
  await p2.evaluate(([key, x]) => localStorage.setItem(key, JSON.stringify({
    context: { residentie: "fr", sociaal: "fr", activiteit: x, start: "2026-07", adres: "a", confirmedAddress: "a", commune: x, insee: x, dep: x },
    project: { unitCount: 1, pax: x, kamers: x, jaarrond: x, strategieNote: x, confirmed: "yes" },
    financials: {}, tax: {}, marketing: {}
  })), [KEY, x]);
  await p2.reload();
  await p2.waitForTimeout(300);
  ok((await p2.evaluate(() => window.__xss)) === undefined, "payload voert geen script uit");
  ok((await p2.locator("#contextCard img, #strategieCard img, #reportKV img, #sideStatus img").count()) === 0, "geen img-element uit opgeslagen waarden");
  ok((await p2.locator("#storeNotice").innerText()).includes("Je eerdere gegevens zijn geladen; bevestig ze opnieuw"), "V1-melding zichtbaar");
  ok(JSON.parse(await p2.evaluate(k => localStorage.getItem(k), KEY)).schema === 3, "schemaversie 3 opgeslagen");
  await p2.reload();
  ok(!(await p2.locator("#storeNotice").isVisible()), "melding komt niet opnieuw");

  // 5. Reset vraagt bevestiging.
  let dialogs = 0;
  p2.once("dialog", d => { dialogs++; d.dismiss(); });
  await p2.click("#btnReset");
  ok(dialogs === 1 && (await p2.evaluate(k => localStorage.getItem(k), KEY)) !== null, "Reset geannuleerd: gegevens blijven");
  p2.once("dialog", d => { dialogs++; d.accept(); });
  await Promise.all([p2.waitForNavigation(), p2.click("#btnReset")]);
  ok(dialogs === 2 && (await p2.evaluate(k => JSON.parse(localStorage.getItem(k) || "{}").tax?.omzetBron, KEY)) !== "mid", "Reset bevestigd: toestand gewist");

  // 6. WP6: beide routes in de echte browser op 1280 en 390 px (oriënterend met begrijpelijke antwoorden, ervaren met begeleiding uit).
  for (const [w, h] of [[1280, 900], [390, 844]]) {
    const cx = await browser.newContext({ viewport: { width: w, height: h }, locale: "nl-NL" });
    const px = await cx.newPage(); px.setDefaultTimeout(5000);
    const errx = []; px.on("pageerror", e => errx.push(String(e)));
    await px.route(/^(?!file:)/, r => r.abort());
    await px.goto(url.href);
    const audit = () => px.evaluate(() => {
      const out = [];
      const vis = e => { const r = e.getBoundingClientRect(); const st = getComputedStyle(e); return r.width > 0 && r.height > 0 && st.visibility !== "hidden" && st.display !== "none"; };
      if (document.documentElement.scrollWidth > document.documentElement.clientWidth) out.push("horizontale scroll");
      const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
      const parse = c => { const m = c.match(/[\d.]+/g).map(Number); return { rgb: m.slice(0, 3), a: m.length > 3 ? m[3] : 1 }; };
      const bgOf = e => { let x = e; while (x) { const q = parse(getComputedStyle(x).backgroundColor); if (q.a > .9) return q.rgb; x = x.parentElement; } return [255, 255, 255]; };
      document.querySelectorAll(".tabpane *,.project-dashboard *").forEach(e => {
        if (!vis(e)) return; const pn = e.closest(".tabpane"); if (pn && getComputedStyle(pn).display === "none") return;
        if (e.matches("button,summary,select,input:not([type=radio]):not([type=checkbox]),label.opt,label.schakelaar")) { if (e.getBoundingClientRect().height < 43.5) out.push("aanraakdoel " + e.tagName + "#" + e.id); }
        if (![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) return;
        const st = getComputedStyle(e), L1 = lum(parse(st.color).rgb), L2 = lum(bgOf(e)); const cr = (Math.max(L1, L2) + .05) / (Math.min(L1, L2) + .05);
        const size = parseFloat(st.fontSize), bold = parseInt(st.fontWeight) >= 700;
        if (cr < ((size >= 24 || (size >= 18.66 && bold)) ? 3 : 4.5)) out.push("contrast " + e.tagName + "." + e.className + " " + cr.toFixed(2));
      });
      if ([...document.querySelectorAll("[aria-live],[role=status]")].some(e => e.parentElement.closest("[aria-live],[role=status]"))) out.push("geneste aria-live");
      return out;
    });
    const schoon = async (l) => { const r = await audit(); ok(r.length === 0, `${w}px ${l}: ${r.slice(0, 4).join("; ")}`); };

    // Oriënterend: keuzehulpen staan dicht met een compacte regel en de knop Help mij kiezen; ik open C en beantwoord daarna A tot F met Ja/Nee/Weet ik niet.
    await px.click('[data-journey="explore"]');
    ok(!(await px.locator('details.hulp[data-hulp="c"]').evaluate(d => d.open)) && !(await px.locator('details.hulp[data-hulp="a"]').evaluate(d => d.open)), `${w}px: oriënterend ziet C en A dicht`);
    ok(await px.locator('#hulp-c [data-hulp-regel="c"] button').count() === 1, `${w}px: compacte regel met knop bij C`);
    await px.locator('#hulp-c [data-hulp-regel="c"] button').click();
    ok(await px.locator('details.hulp[data-hulp="c"]').evaluate(d => d.open) && !(await px.locator('details.hulp[data-hulp="a"]').evaluate(d => d.open)), `${w}px: knop opent C`);
    await px.locator('#hulp-a [data-hulp-regel="a"] button').click();
    ok(await px.locator('details.hulp[data-hulp="a"]').evaluate(d => d.open) && !(await px.locator('details.hulp[data-hulp="c"]').evaluate(d => d.open)), `${w}px: A openen sluit C (één tegelijk)`);
    await px.locator('#hulp-c [data-hulp-regel="c"] button').click();
    ok((await px.locator("#dashOpen").innerText()).includes("Open beslissingen"), `${w}px: dashboard toont Open beslissingen`);
    await schoon("dashboard en Tab 1 (oriënterend)");
    // Toetsenbord: radio kiezen met de spatiebalk houdt de focus in het blok.
    const eerste = px.locator('#hulp-c input[type=radio]').first();
    await eerste.focus(); await px.keyboard.press("Space");
    ok(await px.evaluate(() => !!document.activeElement.closest("#hulp-c")), `${w}px: focus blijft in keuzehulp C na antwoord`);
    ok((await px.locator("#hulp-c-uitkomst").getAttribute("aria-live")) === "polite", `${w}px: uitkomstvlak is aria-live polite`);
    for (const t of ["t1", "t4", "t5"]) {
      await px.click(`[data-tab="${t}"]`);
      const nf = await px.locator(`#${t} fieldset:visible`).count();
      for (let i = 0; i < Math.min(nf, 10); i++) { const f = px.locator(`#${t} fieldset:visible`).nth(i); const k = await f.locator("input[type=radio]").count(); if (k) await f.locator("input[type=radio]").nth(Math.min(1, k - 1)).check({ force: true }); }
      const txt = await px.locator(`#${t}`).innerText();
      ok(!/\b(meuble_non|meuble_classe|own_home|nog_niet|weet_niet|undefined|NaN|\[object)\b/.test(txt), `${w}px: geen ruwe waarden in ${t}`);
      await schoon(t + " (oriënterend)");
    }
    await px.click('[data-tab="t7"]');
    const rap = await px.locator("#reportBesluit").innerText();
    for (const lab of ["Feitelijk vastgesteld", "Door gebruiker bevestigd", "Aanname", "Voorgenomen", "Nog onbekend", "Niet van toepassing", "Niet in de berekening", "In de berekening"]) ok(rap.includes(lab), `${w}px: rapport bevat ${lab}`);
    ok(!/ecosysteem|corpus|—/.test(await px.locator("body").innerText()), `${w}px: geen ecosysteem, corpus of lange streepjes in de zichtbare tekst`);
    await schoon("rapport (oriënterend)");

    // Ervaren: begeleiding uit met het toetsenbord, direct invoeren, tabs doorlopen zonder uitleg te openen.
    await px.click('[data-journey="operate"]');
    ok(!(await px.locator('details.hulp[data-hulp="c"]').evaluate(d => d.open)), `${w}px: ervaren ziet de keuzehulp dicht`);
    ok(await px.locator('[data-hulp-regel]').count() > 0, `${w}px: ervaren ziet een compacte regel bij een open beslissing`);
    await px.locator("#hulpModus").focus(); await px.keyboard.press("Space");
    ok((await px.locator("details.hulp").count()) === 0 && (await px.evaluate(k => JSON.parse(localStorage.getItem(k)).hulp.modus, KEY)) === "uit", `${w}px: begeleiding uit verbergt alle keuzehulpen en bewaart de modus`);
    ok(Object.keys(await px.evaluate(k => JSON.parse(localStorage.getItem(k)).hulp.antw, KEY)).length > 0, `${w}px: begeleiding uit wist de antwoorden niet`);
    await px.click('[data-tab="t1"]');
    await px.selectOption("#residentie", "fr"); await px.selectOption("#sociaal", "fr"); await px.selectOption("#soort", "cdh"); await px.fill("#start", `${YR - 1}-03`);
    for (const t of ["t1", "t2", "t3", "t4", "t5", "t6", "t7"]) { await px.click(`[data-tab="${t}"]`); await schoon(t + " (ervaren, begeleiding uit)"); }
    // Open beslissing aanklikken met begeleiding uit: focus op het veld zelf.
    const chip = px.locator("#dashOpen button.chip").first();
    if (await chip.count()) { await chip.click(); ok(await px.evaluate(() => /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)), `${w}px: link bij open beslissing zet de focus op het veld`); }
    ok(errx.length === 0, `${w}px: geen scriptfouten: ${errx.join("; ")}`);
    await cx.close();
  }


  // 10. V14 (noodverband): hulp blijft open en houdt focus bij het eerste antwoord (muis en toetsenbord, ook na sluiten en heropenen), zijstap, startantwoord, melding bij reset, startjaarknop, open beslissingen als lijst.
  for (const [w, h] of [[1280, 900], [390, 844]]) {
    const cx = await browser.newContext({ viewport: { width: w, height: h }, locale: "nl-NL" });
    const px = await cx.newPage(); px.setDefaultTimeout(5000);
    const err14 = []; px.on("pageerror", e => err14.push(String(e)));
    await px.route(/^(?!file:)/, r => r.abort());
    await px.goto(url.href);
    const tag = ` (V14, ${w}px)`;
    const stand = id => px.evaluate(i => ({ open: document.querySelector(`#hulp-${i} details`).open, inHulp: !!document.activeElement.closest(`#hulp-${i} details`), tag: document.activeElement.tagName }), id);
    const geenOverloop = async l => ok(await px.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), "geen horizontale scroll" + l);
    await px.click('[data-journey="explore"]');
    await px.click('[data-tab="t1"]');
    // Alle hulpen dicht; compacte regel met knop; knop opent en sluit de andere (één tegelijk).
    ok(await px.locator("details.hulp[open]").count() === 0, "alle hulpen standaard dicht" + tag);
    await px.locator('#hulp-a [data-hulp-regel="a"] button').click();
    await px.locator('#hulp-c [data-hulp-regel="c"] button').click();
    ok(await px.locator("details.hulp[open]").count() === 1 && (await stand("c")).open, "één hulp tegelijk open" + tag);
    // Muis: native samenvatting openen en sluiten (a), dan eerste antwoord.
    await px.click("#hulp-c summary"); // sluit
    ok(!(await stand("c")).open, "samenvatting sluit" + tag);
    await px.click("#hulp-a summary"); await px.waitForTimeout(100); // opent a, sluit andere
    ok((await stand("a")).open && !(await stand("c")).open, "samenvatting opent a en sluit de rest" + tag);
    await px.click("#hulp-a summary"); await px.click("#hulp-a summary"); // sluiten en heropenen: de kern van de fout
    ok((await stand("a")).open, "heropend" + tag);
    await px.locator("#hulp-a label.opt").first().click();
    await px.waitForTimeout(150);
    let st = await stand("a");
    ok(st.open && st.inHulp && st.tag === "INPUT", "muis: na sluiten en heropenen blijft het eerste antwoord open met focus in de hulp" + tag);
    await px.locator("#hulp-a label.opt").nth(2).click();
    await px.waitForTimeout(100);
    st = await stand("a"); ok(st.open && st.inHulp, "muis: ook het volgende antwoord houdt de hulp open" + tag);
    // Toetsenbord: Enter op de samenvatting, Tab naar de eerste radio, Spatie.
    await px.focus("#hulp-c summary"); await px.keyboard.press("Enter"); await px.waitForTimeout(100);
    ok((await stand("c")).open && !(await stand("a")).open, "toetsenbord: Enter opent C en sluit A" + tag);
    await px.keyboard.press("Enter"); await px.waitForTimeout(50); await px.keyboard.press("Enter"); await px.waitForTimeout(50); // sluiten en heropenen
    ok((await stand("c")).open, "toetsenbord: heropend" + tag);
    await px.keyboard.press("Tab");
    await px.keyboard.press("Tab");
    // Tab 1 (zijstapkop is geen focusdoel); de focus staat nu op de eerste radio van C of daarvoor.
    await px.locator("#hulp-c input[type=radio]").first().focus();
    await px.keyboard.press("Space");
    await px.waitForTimeout(150);
    st = await stand("c");
    ok(st.open && st.inHulp && st.tag === "INPUT", "toetsenbord: eerste antwoord laat de hulp open met focus in de hulp" + tag);
    // Zijstap: kop, regel en Terug naar het veld.
    const ct = await px.locator("#hulp-c details").textContent();
    ok(ct.includes("Zijstap: help mij kiezen") && ct.includes("Wat je hier invult, komt na Neem over in je profiel.") && ct.includes("Terug naar Fiscale residentie"), "zijstap: kop, korte regel en terugweg" + tag);
    await px.click("#hulp-c .hulp-terug a");
    ok(await px.evaluate(() => document.activeElement.id) === "residentie", "Terug naar het veld geeft het veld focus" + tag);
    await geenOverloop(" met open hulp" + tag);
    // Startantwoord: ingevuld veld wordt ingelezen en getoond.
    await px.selectOption("#sociaal", "eea");
    await px.locator('#hulp-d [data-hulp-regel="d"] button, #hulp-d summary').first().click();
    if (!(await stand("d")).open) await px.click("#hulp-d summary");
    ok((await px.locator("#hulp-d").innerText()).includes("Je hebt dit al ingevuld: Ander EU/EER-stelsel"), "hulp D toont wat al is ingevuld" + tag);
    await px.click('[data-tab="t5"]');
    await px.selectOption("#btwBasis", "incl");
    await px.click("#hulp-btw summary"); await px.waitForTimeout(150);
    ok(await px.locator('[data-hulp-focus="btw.q1.incl"]').isChecked(), "btw-hulp leest de gekozen prijsbasis in" + tag);
    // Reset met melding: sociaal regime kiezen, startmaand wijzigen.
    await px.click('[data-tab="t4"]');
    await px.selectOption("#socialMode", "micro");
    await px.click('[data-tab="t1"]');
    await px.fill("#start", `${YR}-02`);
    await px.click('[data-tab="t4"]');
    const rm = px.locator("#resetSocialMode");
    ok(await rm.isVisible() && (await rm.innerText()).includes("teruggezet omdat je de startmaand wijzigde; kies opnieuw") && !/micro\b(?!-)|patrimoine|unknown/.test(await rm.innerText()), "melding bij teruggevallen sociaal regime, zonder ruwe waarde" + tag);
    await rm.locator("button").click();
    ok((await stand("d2")).open && await px.evaluate(() => document.activeElement.getAttribute("data-hulp-focus")) === "d2.summary", "knop in de melding opent de hulp en geeft de samenvatting focus" + tag);
    // Startjaar: tegenstrijdigheid met knop, alleen op klik.
    await px.click('[data-tab="t1"]');
    const sj = px.locator("#startConflict");
    ok(await sj.isVisible() && (await px.inputValue("#startjaar")) === "nee", "startjaar: melding in Tab 1 en het veld is niet stil gewijzigd" + tag);
    await sj.locator("button").click();
    ok((await px.inputValue("#startjaar")) === "start" && !(await sj.isVisible()) && await px.evaluate(() => document.activeElement.id) === "start", "startjaar: knop zet het startjaar en laat de melding verdwijnen" + tag);
    await px.fill("#start", `${YR - 1}-03`);
    await px.click('[data-tab="t4"]');
    const sw = px.locator("#startjaarWarn");
    ok(await sw.isVisible() && (await sw.locator("button").innerText()).includes("Zet startjaar op"), "startjaar: knop ook in Tab 4" + tag);
    await sw.locator("button").click();
    ok((await px.inputValue("#startjaar")) === "na" && !(await sw.isVisible()), "startjaar: Tab 4 zet het jaar na het startjaar" + tag);
    // Open beslissingen: lijst in tabvolgorde met tabkoppen, geen tabvorm, geen overloop.
    const chips = await px.evaluate(() => [...document.querySelectorAll("#dashOpen button.chip")].map(b => ({ tab: b.dataset.gaTab, tekst: b.innerText, radius: getComputedStyle(b).borderRadius, br: b.getBoundingClientRect().right, ww: document.documentElement.clientWidth })));
    ok(chips.length >= 3 && chips.every((c, i) => i === 0 || c.tab >= chips[i - 1].tab), "chips in tabvolgorde" + tag);
    ok(chips.every(c => /Tab \d: /.test(c.tekst)) && chips.every(c => c.radius === "0px") && chips.every(c => c.br <= c.ww), "chips noemen de tab, zijn geen tabvorm en lopen niet over" + tag);
    ok((await px.locator("#dashOpen h3.dash-tabkop").count()) >= 2, "kleine tabkoppen" + tag);
    await geenOverloop(" op het dashboard" + tag);
    ok(err14.length === 0, "geen scriptfouten" + tag + ": " + err14.join("; "));
    await cx.close();
  }

  // 9. Keurder-scenario btw: hulp Weet ik niet, begeleiding uit, daarna het veld zelf zetten.
  {
    const cx = await browser.newContext({ viewport: { width: 1100, height: 900 }, locale: "nl-NL" });
    const px = await cx.newPage(); px.setDefaultTimeout(5000);
    const errb = []; px.on("pageerror", e => errb.push(String(e)));
    await px.route(/^(?!file:)/, r => r.abort());
    await px.goto(url.href);
    await px.click('[data-tab="t5"]');
    await px.click("#hulp-btw summary");
    await px.check('[data-hulp-focus="btw.q1.weet_niet"]');
    await px.locator("#hulpModus").focus(); await px.keyboard.press("Space");
    ok((await px.locator("details.hulp").count()) === 0, "btw-scenario: begeleiding uit, hulp onzichtbaar");
    const reden = "niet bekend of prijzen en omzet incl. of excl. btw zijn";
    const poortTekst = async () => { await px.click('[data-tab="t4"]'); const x = await px.locator("#t4").innerText(); await px.click('[data-tab="t5"]'); return x; };
    ok((await poortTekst()).includes(reden), "btw-scenario: poort dicht door hulp-antwoord Weet ik niet");
    ok((await px.locator("#dashOpen").innerText()).includes("Btw: prijsbasis"), "btw-scenario: Open beslissingen toont Btw: prijsbasis bij begeleiding uit");
    await px.locator('#dashOpen button.chip[data-ga-veld="btwBasis"]').click();
    ok(await px.locator("#t5").isVisible() && await px.evaluate(() => document.activeElement.id) === "btwBasis", "btw-scenario: link gaat naar Tab 5 en het veld btwBasis");
    await px.selectOption("#btwBasis", "incl");
    ok(!(await poortTekst()).includes(reden) && (await px.locator("#t4").evaluate(() => document.body.innerText)).includes("Omzet incl. btw is niet omgerekend"), "btw-scenario: incl blokkeert met eigen reden");
    await px.selectOption("#btwBasis", "excl");
    ok(!(await poortTekst()).includes(reden) && !(await px.locator("#dashOpen").innerText()).includes("Btw: prijsbasis"), "btw-scenario: eigen keuze excl opent de poortreden en sluit de open beslissing");
    ok(errb.length === 0, "btw-scenario: geen scriptfouten: " + errb.join("; "));
    await cx.close();
  }

  ok(errors.length === 0 && errors2.length === 0, "geen scriptfouten: " + errors.concat(errors2).join("; "));
} finally {
  await browser.close();
}
console.log("GîteKompas browser: " + n + " controles geslaagd.");
