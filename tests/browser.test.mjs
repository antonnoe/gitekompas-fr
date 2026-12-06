// Echte-browsertest met Playwright (Chromium): laden, invullen, rapport zonder invoer, localStorage met XSS-payload, reset.
// Lokaal draaien: node tests/browser.test.mjs  (vereist het pakket "playwright" met een Chromium-installatie; zie CLAUDE.md).
// Zonder netwerk: alle externe verzoeken (lettertypen, adreszoeker) worden afgebroken; de pagina wordt als bestand geladen.
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const url = new URL("../index.html", import.meta.url);
const KEY = "gitekompas_v1";
const YR = new Date().getFullYear();
let n = 0;
const ok = (v, m) => { n++; if (!v) throw new Error("FOUT: " + m); };

// Naar een stap via de navigatie (op een smal scherm eerst de Stappen-knop). Vervangt de oude tabklik (pakket 1: tabs zijn stappen).
const gaNaarStap = async (p, nr) => {
  const bar = p.locator("#barBtn");
  if (await bar.isVisible() && (await bar.getAttribute("aria-expanded")) !== "true") await bar.click();
  await p.click(`#nav [data-stap="${nr}"]`);
};

// Pakket 3: de uitkomst staat in de uitleg zelf (.hulp-uit in het blok); #hulp-X-uitkomst is alleen nog de verborgen live-regio. uitLoc geeft een locator-achtig object dat nooit wacht op een ontbrekende uitkomst.
const uitLoc = (p, id) => ({
  innerText: async () => (await p.locator(`#hulp-${id} .hulp-uit`).count()) ? p.locator(`#hulp-${id} .hulp-uit`).innerText() : "",
  getAttribute: a => p.locator(`#hulp-${id}-uitkomst`).getAttribute(a)
});

// Na Gebruik dit klapt de uitleg dicht en staat de focus op het veld; wie verder wil met de hulp opent hem weer.
const heropen = async (p, id) => { if (!(await p.locator(`#hulp-${id} details`).evaluate(d => d.open))) await p.click(`#hulp-${id} summary`); };
const src18Vol = readFileSync(new URL(import.meta.url), "utf8").match(/const VOL = (\{.*\});/)[1];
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
  ok((await page.title()).length > 0 && await page.locator("#stap-0").isVisible() && !(await page.locator("#stap-1").isVisible()), "pagina laadt op het voorblad (stap 0)");
  ok((await page.locator("#dashMetrics").innerText()).includes("Nog open"), "dashboard zegt Nog open zonder invoer");

  // 2. Rapport zonder invoer, als print-weergave.
  await gaNaarStap(page, 7);
  await page.emulateMedia({ media: "print" });
  const printText = await page.locator("body").innerText();
  ok(!/Tab 7/.test(printText), "geen kop Tab 7 in de printversie");
  ok(printText.includes("Voorlopig, onbevestigd"), "vaste regel Voorlopig, onbevestigd in print");
  ok(!printText.includes("20.000"), "geen € 20.000 in de printversie");
  const report = await page.locator("#report").innerText();
  ok(report.includes("Nog open") && !/€\s?\d/.test(await page.locator("#reportKPIs").innerText()), "geen bedrag als kerncijfer");
  ok(!/\b(mixed|seasonal|yearround|eea)\b/.test(report), "geen ruwe enumwaarden");
  ok((report.match(/1\.0 \(stappenmodel\)/g) || []).length === 1, "één versievermelding (1.0 (stappenmodel))");
  await page.emulateMedia({ media: "screen" });

  // 3. Invullen: Stap 1 en 2 met sociaal Onbekend telt als afgerond.
  await gaNaarStap(page, 1);
  await page.selectOption("#residentie", "non");
  await page.selectOption("#sociaal", "unknown");
  await gaNaarStap(page, 2);
  await page.selectOption("#soort", "meuble");
  await page.selectOption("#classificatie", "geclassificeerd");
  await page.fill("#start", `${YR}-07`);
  ok(/^Zelf ingevuld: 5 van \d+ velden$/.test((await page.locator("#qualityLabel").innerText()).trim()), "Stap 1 en 2 met Onbekend: Zelf ingevuld, 5 van M velden");

  // Project, kosten, marketing en omzetbron; startjaar juli van het huidige jaar: 184 dagen, 30% van 184 = 55 nachten x 100 = 5.500.
  await gaNaarStap(page, 3);
  await page.fill("#eigenGebruik", "0");
  await page.click("#stapJa-3"); // Klopt dit? Ja zet de bestaande vlag en gaat naar stap 4
  await gaNaarStap(page, 4);
  await page.click("#stapJa-4");
  await gaNaarStap(page, 4);
  await gaNaarStap(page, 5);
  await page.fill("#avgPrice", "100");
  await page.fill("#occMid", "30");
  await page.fill("#shareAirbnb", "100"); await page.fill("#shareBooking", "0"); await page.fill("#shareDirect", "0");
  await page.fill("#feeAirbnb", "15");
  await page.click("#stapJa-5");
  await gaNaarStap(page, 5);
  await page.selectOption("#omzetBron", "mid");
  await gaNaarStap(page, 2);
  ok((await page.locator("#startjaar").inputValue()) === "nee", "standaard Nee blijft staan tot de gebruiker kiest");
  const hint = await page.locator("#startjaarHint").innerText();
  ok(await page.locator("#startjaarHint").isVisible() && hint.includes(`Je startmaand is ${YR}-07, dus waarschijnlijk: Ja, dit is het startjaar`), "hulpregel met suggestie bij het startjaarveld: " + hint);
  await page.selectOption("#startjaar", "start");
  await gaNaarStap(page, 0);
  const dash = await page.locator("#dashMetrics").innerText();
  ok(dash.includes("5.500"), "startjaar-omzet 5.500 in het dashboard: " + dash.replace(/\n/g, " "));
  await gaNaarStap(page, 2);
  ok((await page.locator("#startjaarWarn").isVisible()) === false, "geen startjaarwaarschuwing bij consistente invoer");
  await page.selectOption("#startjaar", "nee");
  ok(await page.locator("#startjaarWarn").isVisible(), "waarschuwing bij tegenstrijdige invoer");
  ok((await page.locator("#startjaar").inputValue()) === "nee", "veld niet stilzwijgend gewijzigd");

  // 3b. Btw-keuze, btw-regel in het rapport en niet-resident-regel (GK-002, GK-006).
  await gaNaarStap(page, 5);
  ok((await page.locator("#btwBasis").inputValue()) === "excl", "btw-keuze staat standaard op excl.");
  ok((await page.locator("#btwWarn").innerText()).trim() === "", "geen btw-waarschuwing bij excl.");
  await page.selectOption("#btwBasis", "incl");
  const btwTekst = await page.locator("#btwWarn").innerText();
  ok(btwTekst.includes("rekent de btw niet uit") && btwTekst.includes("excl. btw"), "waarschuwing bij incl. btw zichtbaar: " + btwTekst);
  ok(JSON.parse(await page.evaluate(k => localStorage.getItem(k), KEY)).tax.btwBasis === "incl", "btw-keuze opgeslagen");
  await gaNaarStap(page, 6);
  ok((await page.locator("#btwBox").innerText()).includes("BOI-TVA-CHAMP-10-10-50-20"), "btw-regel met bron in Stap 6");
  const tab4 = await page.locator("#stap-6").innerText();
  ok(tab4.includes("Je aangifte in je woonstaat is apart nodig") && tab4.includes("art. 3 en 19 A"), "niet-resident-regel in Stap 6");
  await gaNaarStap(page, 7);
  const rapport = await page.locator("#report").innerText();
  ok(rapport.includes("para-hôtellerie") && rapport.includes("85.000") && rapport.includes("37.500") && rapport.includes("Service-Public F21746"), "btw-regel in het rapport");
  ok(rapport.includes("Je aangifte in je woonstaat is apart nodig") && rapport.includes("verdrag Nederland-Frankrijk art. 6 en 24 A"), "niet-resident-regel in het rapport");
  const stempelNaam = await page.locator("#reportPeil .peil-stempel").getAttribute("aria-label");
  ok(/^Gecontroleerd tegen Peil, stand \d{1,2} \p{L}+ \d{4}/u.test(stempelNaam || ""), "Peil-stempel: aria-label begint met de zichtbare tekst: " + stempelNaam);
  ok(rapport.includes("Barème inkomsten 2025") && rapport.includes("Schumacker"), "barèmejaar en beperkingen in het rapport");
  await gaNaarStap(page, 5);
  await page.selectOption("#btwBasis", "excl").catch(() => {});

  // 3c. Toetsenbordnavigatie tussen tabs (GK-015).
  // Tabs zijn stappen geworden: de navigatie is geen tablist; de huidige stap heeft aria-current="step" en een sprong zet de focus op de h1.
  await gaNaarStap(page, 1);
  ok(await page.locator('#nav [data-stap="1"]').getAttribute("aria-current") === "step" && await page.locator('#nav [aria-current="step"]').count() === 1, "precies één stap heeft aria-current=step");
  ok(await page.evaluate(() => document.activeElement.id) === "stap-1-kop", "focus staat na een sprong op de kop van de stap");
  await gaNaarStap(page, 7);
  ok(await page.locator("#stap-7").isVisible() && !(await page.locator("#stap-1").isVisible()) && await page.locator('#nav [data-stap="7"]').getAttribute("aria-current") === "step", "sprong naar stap 7 zonder volgorde");
  await gaNaarStap(page, 0);
  ok((await page.getAttribute("#dashMetrics", "aria-live")) === "polite" && (await page.getAttribute("#taxResult", "aria-live")) === "polite", "aria-live op dashboard en resultaat");

  // 3d. Klik op een route-knop gaat meteen naar de aanbevolen volgende stap (V5).
  await gaNaarStap(page, 0);
  await page.click('[data-journey="operate"]');
  // Het profiel (stap 1) is hier ingevuld maar er is geen locatie: dat is nu stap 2 (voorheen hoorde de locatie bij Stap 1 en 2).
  await gaNaarStap(page, 2);
  ok(await page.locator("#stap-2").isVisible() && (await page.getAttribute('#nav [data-stap="2"]', "aria-current")) === "step", "route-knop zonder locatie gaat naar stap 2");
  const ctx3 = await browser.newContext({ viewport: { width: 1100, height: 900 }, locale: "nl-NL" }); const p3 = await ctx3.newPage(); p3.setDefaultTimeout(5000);
  await p3.route(/^(?!file:)/, r => r.abort());
  await p3.goto(url.href);
  await p3.evaluate(([key, yr]) => localStorage.setItem(key, JSON.stringify({ schema: 2,
    context: { residentie: "fr", sociaal: "fr", activiteit: "meuble_non", start: yr + "-07", adres: "1 rue X", confirmedAddress: "1 rue X", commune: "Y", insee: "75056", dep: "75" },
    project: {}, financials: {}, tax: {}, marketing: {} })), [KEY, YR]);
  await p3.reload();
  await gaNaarStap(p3, 0);
  await p3.click('[data-journey="start"]');
  await gaNaarStap(p3, 3);
  ok(await p3.locator("#stap-3").isVisible() && (await p3.getAttribute('#nav [data-stap="3"]', "aria-current")) === "step", "route-knop met bevestigd profiel gaat naar stap 3 (project)");
  await p3.waitForFunction(() => document.getElementById("main").getBoundingClientRect().top < window.innerHeight); // vloeiend scrollen; sinds V8 staat er ook een schema-2-melding boven
  ok(await p3.evaluate(() => { const r = document.getElementById("main").getBoundingClientRect(); return r.top < window.innerHeight; }), "hoofdgebied (#main) is in beeld");
  await gaNaarStap(p3, 0);
  await p3.click('[data-journey="explore"]');
  await gaNaarStap(p3, 3);
  ok(await p3.locator("#stap-3").isVisible(), "route-knop Ik overweeg gaat ook naar de volgende stap (stap 3)");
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
    const laad = async (over) => { await p7.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [KEY, seed(over)]); await p7.reload(); await gaNaarStap(p7, 6); };
    // Uitgangspunt: bedrag zichtbaar.
    await laad();
    let tx = await p7.locator("#taxResult").innerText();
    ok(tx.includes("20.000") && !tx.includes("Niet vastgesteld"), "uitgangspunt: belastbare basis als bedrag: " + tx.replace(/\n/g, " ").slice(-200));
    // Scenario 1: tegenstrijdige startjaarinstelling (start 2024-12 met 'na') en prognosejaar (start 2027-03 met 'start').
    await gaNaarStap(p7, 2);
    await p7.selectOption("#startjaar", "na");
    await gaNaarStap(p7, 6);
    tx = await p7.locator("#taxResult").innerText();
    ok(tx.includes("Niet vastgesteld") && tx.includes("Tegenstrijdige startjaarinstelling: los dit op in stap 2"), "tegenstrijdig startjaar: Niet vastgesteld met melding");
    ok(await p7.locator("#taxResult .alert.danger").first().isVisible() && (await p7.locator("#startjaar").inputValue()) === "na", "melding is rood zichtbaar en het veld is niet gewijzigd");
    await laad({ context: { start: "2027-03" }, tax: { startjaar: "start" } });
    tx = await p7.locator("#taxResult").innerText();
    // Sinds taak 1A: een prognosejaar na het parameterjaar is indicatief (bedragen met label), niet meer Niet vastgesteld.
    ok(tx.includes("Indicatief: berekend met de laatst vastgestelde waarden (micro en sociale lasten 2026, barème inkomstenbelasting inkomsten 2025); de waarden voor 2027 zijn nog niet vastgesteld.") && !tx.includes("Prognose voor 2027") && !tx.includes("Niet vastgesteld:"), "exploitatiejaar 2027: indicatieve bedragen met label");
    await gaNaarStap(p7, 7);
    ok((await p7.locator("#dossierAntwoord").innerText()).includes("Indicatief: berekend met de laatst vastgestelde waarden (micro en sociale lasten 2026"), "rapport (v23, Kort antwoord): label bij prognosejaar");
    // Scenario 2: btw incl.
    await laad();
    await gaNaarStap(p7, 5);
    await p7.selectOption("#btwBasis", "incl");
    await gaNaarStap(p7, 6);
    tx = await p7.locator("#taxResult").innerText();
    ok(tx.includes("Niet vastgesteld") && tx.includes("Omzet incl. btw is niet omgerekend naar omzet excl. btw: voer prijzen excl. btw in en kies excl. btw"), "btw incl.: Niet vastgesteld met melding");
    ok((await p7.locator("#taxResult tr", { hasText: "Belastbare basis (gekozen)" }).innerText()).includes("Niet vastgesteld"), "belastbare basis: Niet vastgesteld, geen bedrag");
    await gaNaarStap(p7, 5);
    await p7.selectOption("#btwBasis", "excl");
    await gaNaarStap(p7, 6);
    ok(!(await p7.locator("#taxResult").innerText()).includes("Niet vastgesteld"), "btw excl.: weer een bedrag");
    // Scenario 3: ontbrekende locatie, en onzekere micro-toegang.
    await laad({ context: { confirmedAddress: "" } });
    tx = await p7.locator("#taxResult").innerText();
    ok(tx.includes("Niet vastgesteld") && tx.includes("locatie"), "locatie ontbreekt: Niet vastgesteld");
    await gaNaarStap(p7, 7);
    ok((await p7.locator("#reportKPIs").innerText()).includes("Niet vastgesteld"), "rapport: Niet vastgesteld zonder locatie");
    await laad({ tax: { regime: "micro" } });
    await gaNaarStap(p7, 6);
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
    await gaNaarStap(px, 2);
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
    const uk = uitLoc(px, "a");
    ok((await uk.getAttribute("role")) === "status" && (await uk.getAttribute("aria-live")) === "polite", "uitkomst staat in een role=status vlak" + tag);
    const ukTekst = await uk.innerText();
    ok(ukTekst.includes("Chambre d’hôtes") && ukTekst.includes("Door gebruiker bevestigd"), "uitkomst met statuslabel als tekst: " + ukTekst.replace(/\n/g, " ").slice(0, 80) + tag);
    ok((await px.locator("#soort").inputValue()) === "", "antwoorden vullen het veld niet in zonder klik" + tag);
    // Grootte van de aanraakdoelen en geen horizontale scroll.
    const maten = await px.evaluate(() => ({ btn: document.querySelector('#hulp-a [data-hulp-act="gebruik"]').getBoundingClientRect().height, opt: document.querySelector("#hulp-a .opt").getBoundingClientRect().height, sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
    ok(maten.btn >= 44 && maten.opt >= 44, "knoppen en keuzerondjes minstens 44 px hoog: " + Math.round(maten.btn) + " en " + Math.round(maten.opt) + tag);
    ok(maten.sw <= maten.iw, "geen horizontale scroll: " + maten.sw + " <= " + maten.iw + tag);
    // Doorgifte op klik: veld ingevuld, focus naar het veld.
    await px.click('#hulp-a [data-hulp-act="gebruik"]');
    ok((await px.locator("#soort").inputValue()) === "cdh" && (await px.evaluate(() => document.activeElement.id)) === "soort", "Gebruik dit vult Type activiteit in en zet de focus op het veld" + tag);
    ok((await px.locator("#statusSoort").innerText()).includes("Door gebruiker bevestigd"), "statuslabel naast het veld na doorgifte" + tag);
    ok((await px.locator("#hulp-a-uitkomst").innerText()).includes("Overgenomen in Type activiteit"), "de live-regio meldt wat Gebruik dit deed" + tag);
    ok(!(await px.locator("#hulp-a details").evaluate(d => d.open)), "na Gebruik dit klapt de uitleg dicht, het veld heeft de focus" + tag);
    await px.click("#hulp-a summary");
    ok((await uk.innerText()).includes("Het veld staat al zo"), "heropend: de uitkomst meldt dat het veld al zo staat" + tag);
    // Veld handmatig afwijkend: geen overschrijving, wel melding.
    await px.selectOption("#soort", "own_home");
    ok((await uk.innerText()).includes("Gebruik dit:") && (await px.locator("#soort").inputValue()) === "own_home", "afwijkend veld: knop Gebruik dit, het veld wordt niet overschreven" + tag);
    // Wis mijn antwoorden: antwoorden weg, veld blijft, focus op de samenvatting.
    await px.click('#hulp-a [data-hulp-act="wis"]');
    ok(await px.locator("#hulp-a input:checked").count() === 0 && (await px.locator("#soort").inputValue()) === "own_home", "Wis mijn antwoorden wist alleen de antwoorden" + tag);
    ok(await px.evaluate(() => document.activeElement.tagName) === "SUMMARY", "na Wis staat de focus op de samenvatting" + tag);
    ok((await uk.innerText()).trim() === "", "uitkomstvlak is leeg zonder antwoorden" + tag);
    // Hulp B: alleen bij meublé.
    await px.selectOption("#soort", "meuble");
    ok(await px.locator("#classificatieBlok").isVisible() && await px.locator("#hulp-b details").count() === 1, "classificatie en hulp B verschijnen bij meublé" + tag);
    ok(!(await px.locator("#hulp-b details").evaluate(d => d.open)), "hulp B standaard dicht" + tag);
    // Pakket 3: de classificatie kies je in het veld zelf; hulp B legt de gekozen waarde uit (geen eigen vraag, geen tweede invoer).
    ok(await px.locator("#classificatieBlok input:visible, #classificatieBlok select:visible, #hulp-b input:visible").count() === 1, "een invoerplek voor de classificatie in Stap 2: alleen het veld zelf" + tag);
    await px.selectOption("#classificatie", "voorgenomen");
    await px.click("#hulp-b summary");
    const bt = await px.locator("#hulp-b").innerText();
    ok(bt.includes("Voorgenomen") && bt.includes("telt niet mee") && bt.includes("Niet geclassificeerd") && bt.includes("niet in de berekening"), "B: voorgenomen met vergelijking, niet in de berekening: " + bt.replace(/\n/g, " ").slice(0, 100) + tag);
    ok(await px.locator("#hulp-b input").count() === 0 && await px.locator('#hulp-b [data-hulp-act="gebruik"]').count() === 0, "B bij Voorgenomen: geen vraag en geen knop, het veld is de keuze" + tag);
    ok((await px.locator("#statusClassificatie").innerText()).includes("Voorgenomen"), "het veld toont het statuslabel Voorgenomen" + tag);
    ok((await px.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)), "geen horizontale scroll met de vergelijking" + tag);
    ok((await px.locator("#activiteitAfgeleid").innerText()).includes("Meublé non classé"), "de tool rekent met niet geclassificeerd bij voorgenomen" + tag);
    // Bij Geclassificeerd stelt hulp B de ene verificatievraag; het antwoord blijft in het geheugen en verandert het veld niet.
    await px.selectOption("#classificatie", "geclassificeerd");
    ok(await px.locator("#hulp-b input").count() === 3 && await px.locator('#hulp-b [data-hulp-focus="b.q1.geldig"]').count() === 1, "B bij Geclassificeerd: de vraag over de geldigheid" + tag);
    await px.check('[data-hulp-focus="b.q1.verlopen"]');
    ok((await px.locator("#classificatie").inputValue()) === "geclassificeerd", "een antwoord in de hulp verandert het veld niet zonder klik" + tag);
    await px.click('#hulp-b [data-hulp-act="gebruik"]');
    ok((await px.locator("#classificatie").inputValue()) === "geen" && (await px.locator("#statusClassificatie").innerText()).includes("Aanname"), "Gebruik dit: verlopen geeft Niet geclassificeerd met label Aanname" + tag);
    await px.selectOption("#classificatie", "voorgenomen");
    // Persistentie: schema 4; antwoorden van een keuzehulp bij één veld worden niet bewaard, de status wel.
    const bewaard = JSON.parse(await px.evaluate(k => localStorage.getItem(k), KEY));
    ok(bewaard.schema === 4 && bewaard.context.soort === "meuble" && bewaard.context.classificatie === "voorgenomen" && bewaard.context.activiteit === "meuble_non" && bewaard.hulp.status["context.classificatie"] === "voorgenomen" && bewaard.hulp.antw["b.q1"] === undefined, "opgeslagen toestand: schema 4, soort, classificatie, status; geen hulpantwoord" + tag);
    await px.reload();
    await gaNaarStap(px, 2);
    ok((await px.locator("#classificatie").inputValue()) === "voorgenomen" && await px.locator("#hulp-b input").count() === 0, "na herladen staat het veld er nog en de hulp is dicht en zonder vraag" + tag);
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
    await gaNaarStap(pm, 2);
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
    await gaNaarStap(px, 1);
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
    const ck = uitLoc(px, "c"); let ct = await ck.innerText();
    ok(ct.includes("Niet vastgesteld") && ct.includes("geen gunstige aanname") && !/€\s?\d/.test(ct), "Weet ik niet: Niet vastgesteld, geen voorstel, geen bedragen: " + ct.replace(/\n/g, " ").slice(0, 90) + tag);
    ok((await px.locator("#residentie").inputValue()) === "", "antwoorden vullen de residentie niet in zonder klik" + tag);
    const maten = await px.evaluate(() => ({ btn: document.querySelector('#hulp-c [data-hulp-act="gebruik"]').getBoundingClientRect().height, opt: document.querySelector("#hulp-c .opt").getBoundingClientRect().height }));
    ok(maten.btn >= 44 && maten.opt >= 44, "knoppen en keuzerondjes minstens 44 px hoog" + tag);
    await geenScroll("hulp C");
    await px.click('#hulp-c [data-hulp-act="gebruik"]');
    ok((await px.locator("#residentie").inputValue()) === "unknown" && (await px.evaluate(() => document.activeElement.id)) === "residentie", "Gebruik dit zet residentie op Niet vastgesteld en de focus op het veld" + tag);
    ok((await px.locator("#statusResidentie").innerText()).includes("Nog onbekend"), "statuslabel Nog onbekend naast residentie" + tag);
    // Doorgifte non: Voorlopige inschatting met aanname.
    await heropen(px, "c");
    for (const q of ["c.q1.nee", "c.q2.nee", "c.q3.nee", "c.q4.nee"]) await px.check('[data-hulp-focus="' + q + '"]');
    ct = await ck.innerText();
    ok(ct.includes("Voorlopige inschatting: niet-resident") && ct.includes("Aanname"), "geen Frans criterium: voorlopige inschatting niet-resident, label Aanname" + tag);
    ok((await px.locator("#residentie").inputValue()) === "unknown", "residentie blijft Niet vastgesteld tot de klik" + tag);
    await px.click('#hulp-c [data-hulp-act="gebruik"]');
    ok((await px.locator("#residentie").inputValue()) === "non" && (await px.locator("#statusResidentie").innerText()).includes("Aanname"), "na klik: Niet-resident met label Aanname" + tag);
    // Hulp D met het toetsenbord.
    await px.focus("#hulp-d summary"); await px.keyboard.press("Enter"); await px.keyboard.press("Tab");
    ok((await focusKey()) === "d.q1.fr", "Tab naar het eerste keuzerondje van D" + tag);
    for (const q of ["d.q1.fr", "d.q2.geen", "d.q3.nee", "d.q5.fr"]) await px.check('[data-hulp-focus="' + q + '"]');
    const dk = uitLoc(px, "d"), dt = await dk.innerText();
    ok(dt.includes("Voorlopige inschatting: Frans stelsel") && dt.includes("1. Bestaande verzekering") && dt.includes("2. Mogelijke verzekeringsplicht") && dt.includes("nog te verifiëren"), "D: voorlopig, twee onderdelen, EU-regels nog te verifiëren: " + dt.replace(/\n/g, " ").slice(0, 100) + tag);
    ok((await px.locator("#sociaal").inputValue()) === "", "D vult het sociaal stelsel niet in zonder klik" + tag);
    await geenScroll("hulp D");
    await px.click('#hulp-d [data-hulp-act="gebruik"]');
    ok((await px.locator("#sociaal").inputValue()) === "fr" && (await px.locator("#statusSociaal").innerText()).includes("Aanname"), "na klik: sociaal stelsel Frans met label Aanname" + tag);
    // Niet vastgesteld in de rest van de tool: contextkaart en Stap 6.
    await px.selectOption("#residentie", "unknown");
    await gaNaarStap(px, 2);
    await px.selectOption("#soort", "cdh"); await px.fill("#start", "2025-03");
    const kaart = await px.locator("#contextCard").innerText();
    ok(kaart.includes("Residentie: Niet vastgesteld") && kaart.includes("geen belasting- of sociale bedragen"), "contextkaart: residentie Niet vastgesteld met waarschuwing" + tag);
    await gaNaarStap(px, 6);
    const t4 = await px.locator("#taxResult").innerText();
    ok(t4.includes("Niet vastgesteld") && t4.includes("fiscale residentie is niet vastgesteld"), "Stap 6: Niet vastgesteld met reden residentie" + tag);
    // D2 in Stap 6.
    ok(await px.locator("#hulp-d2 details").count() === 1, "hulp D2 staat in Stap 6" + tag);
    await px.focus("#hulp-d2 summary"); await px.keyboard.press("Enter");
    ok(await px.locator("#hulp-d2 input").count() === 0, "D2 heeft geen eigen vraag meer: het sociaal regime kies je in het veld" + tag);
    const d2t = await uitLoc(px, "d2").innerText();
    ok((d2t.includes("Niet vastgesteld") && d2t.includes("profiel")) || (d2t.includes("Nog niet vast te stellen") && d2t.includes("fiscale huishouden")), "D2 met onvolledig profiel: niet vast te stellen, met de reden (het huishouden in stap 1 of het profiel)" + tag);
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
    // Kostenchecklist in Stap 4.
    await gaNaarStap(px, 3); await px.fill("#unitCount", "3");
    await gaNaarStap(px, 4);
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
    await geenScroll("Stap 4");
    // Hulp E in Stap 6 met het toetsenbord.
    await gaNaarStap(px, 6);
    ok(await px.locator("#hulp-e details").count() === 1 && !(await px.locator("#hulp-e details").evaluate(d => d.open)), "hulp E is native details en standaard dicht" + tag);
    ok((await px.locator("#hulp-e-uitkomst").getAttribute("role")) === "status" && (await px.locator("#hulp-e-uitkomst").getAttribute("aria-live")) === "polite", "uitkomst van E is een role=status met aria-live" + tag);
    await px.focus("#hulp-e summary"); await px.keyboard.press("Enter");
    ok(await px.locator("#hulp-e details").evaluate(d => d.open), "Enter opent hulp E" + tag);
    // Pakket 3: het fiscale huishouden is het veld in stap 1, niet meer een vraag in de hulp; bij een onvolledig profiel is er geen vraag.
    ok(await px.locator("#hulp-e input").count() === 0, "onvolledig profiel: E toont geen vraag en dus geen tweede invoerplek" + tag);
    let et = await uitLoc(px, "e").innerText();
    ok((et.includes("Niet vastgesteld") || et.includes("Nog niet vast te stellen")) && !/\bLMP\b.*Voorlopige/.test(et) && !(await px.locator('#hulp-e [data-hulp-act="gebruik"]').count()), "onvolledig profiel: Niet vastgesteld, geen status en geen voorstel: " + et.replace(/\n/g, " ").slice(0, 100) + tag);
    ok((await px.locator("#verhuurStatus").inputValue()) === "lmnp", "E wijzigt de verhuurstatus niet zonder klik" + tag);
    await geenScroll("hulp E");
    // Regimevergelijking.
    await gaNaarStap(px, 7);
    ok(await px.locator("#regimeVergelijking table").count() === 1, "regimevergelijking staat in Stap 6" + tag);
    const rv = await px.locator("#regimeVergelijking").innerText();
    ok(rv.includes("Kanttekeningen") && rv.includes("geen advies") && !rv.toLowerCase().includes("lager is beter"), "vergelijking met kanttekeningen, zonder oordeel" + tag);
    await gaNaarStap(px, 6);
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
    const uit = async id => (await (id.startsWith("hulp-") ? uitLoc(px, id.replace(/^hulp-|-uitkomst$/g, "")) : px.locator("#" + id)).innerText()).replace(/\n/g, " ");
    // ZFRR-controlelijst in Stap 6.
    await gaNaarStap(px, 6);
    ok(await px.locator("#hulp-zfrr details").count() === 1 && !(await px.locator("#hulp-zfrr details").evaluate(d => d.open)), "ZFRR-lijst is native details en standaard dicht" + tag);
    ok((await px.locator("#hulp-zfrr-uitkomst").getAttribute("role")) === "status" && (await px.locator("#hulp-zfrr-uitkomst").getAttribute("aria-live")) === "polite", "uitkomst van de ZFRR-lijst is role=status met aria-live" + tag);
    await px.focus("#hulp-zfrr summary"); await px.keyboard.press("Enter"); await px.keyboard.press("Tab");
    // Pakket 4: eerst de regel Let op, twee regelingen met een link naar het artikel (nieuw tabblad, rel=noopener), dan de eerste voorwaarde.
    ok(await px.evaluate(() => { const a = document.activeElement; return a.tagName === "A" && a.rel.includes("noopener") && a.target === "_blank" && a.href === "https://infofrankrijk.com/belastingvoordelen-voor-ondernemers-in-franse-plattelandszones-zfrr/" && a.title === "Artikel over de sociale vrijstelling bij aanwerving"; }), "Tab gaat eerst naar de link over de sociale vrijstelling bij aanwerving (rel=noopener, nieuw tabblad)" + tag);
    ok((await px.locator("#hulp-zfrr").innerText()).includes("Let op, twee regelingen"), "regel Let op, twee regelingen staat in de ZFRR-lijst" + tag);
    ok(await px.locator('#hulp-zfrr [data-hulp-act="wis"]').count() === 0, "Wis mijn antwoorden staat er niet zolang er geen antwoorden zijn" + tag);
    await px.keyboard.press("Tab");
    ok((await focusKey()) === "zfrr.z1.ja", "Tab gaat daarna naar het eerste keuzerondje van de ZFRR-lijst" + tag);
    const lijst = await px.locator("#hulp-zfrr").innerText();
    ok(lijst.includes("Waarom:") && lijst.includes("Zo controleer je dit:") && lijst.includes("Bron:") && lijst.includes("minder dan 11 werknemers") && lijst.includes("gelezen 4 december 2026"), "per voorwaarde waarom, controle en bron met datum; getal via token" + tag);
    ok(await px.locator("#hulp-zfrr fieldset").count() === 8 && await px.locator("#hulp-zfrr legend").count() === 8, "acht voorwaarden, elk een fieldset met legend" + tag);
    await px.keyboard.press("Space");
    ok(await px.locator('[data-hulp-focus="zfrr.z1.ja"]').isChecked() && (await focusKey()) === "zfrr.z1.ja", "Spatie kiest Ja en de focus blijft staan" + tag);
    ok((await px.locator("#zfrrAfleiding").innerText()).includes("Nog onbekend") && (await px.locator("#zfrrVoorwaarden").inputValue()) === "unknown", "één Ja is niet genoeg: voorwaarden blijven Nog onbekend" + tag);
    await px.check('[data-hulp-focus="zfrr.z2.nee"]');
    let zt = await uit("hulp-zfrr-uitkomst");
    ok(zt.includes("geen ZFRR-vrijstelling") && zt.includes("Wat de tool nu toepast"), "een Nee zet ZFRR uit: " + zt.slice(0, 80) + tag);
    ok(await px.locator('#hulp-zfrr [data-hulp-act="gebruik"]').count() === 0, "geen knop Gebruik dit: de antwoorden zijn zelf de invoer" + tag);
    ok((await px.locator("#zfrrVoorwaarden").inputValue()) === "no" && (await px.locator("#zfrrAfleiding").innerText()).includes("niet aan alle voorwaarden voldaan") && (await px.locator("#zfrrAfleiding").innerText()).includes("Door gebruiker bevestigd"), "het antwoord Nee zet de voorwaarden direct op Nee met statuslabel" + tag);
    ok(!(await px.locator("#zfrrVoorwaarden").isVisible()) && !(await px.locator("#zfrrDiensten").isVisible()), "de afgeleide velden zijn geen tweede invoerplek (verborgen)" + tag);
    ok(await px.locator('#hulp-zfrr [data-hulp-act="wis"]').count() === 1, "Wis mijn antwoorden verschijnt zodra er antwoorden zijn" + tag);
    await px.check('[data-hulp-focus="zfrr.z2.weet_niet"]');
    zt = await uit("hulp-zfrr-uitkomst");
    ok(zt.includes("past de tool de vrijstelling niet toe") && zt.includes("rescrit"), "Weet ik niet: geen vrijstelling, verwijzing naar rescrit" + tag);
    ok((await px.locator("#zfrrVoorwaarden").inputValue()) === "unknown" && (await px.locator("#zfrrAfleiding").innerText()).includes("Nog onbekend"), "Weet ik niet: direct unknown, status Nog onbekend" + tag);
    ok((await px.locator("#hulp-zfrr-uitkomst").innerText()).includes("Je gegevens zijn bijgewerkt"), "de live-regio meldt dat de gegevens zijn bijgewerkt" + tag);
    await heropen(px, "zfrr");
    const zmaat = await px.evaluate(() => document.querySelector("#hulp-zfrr .opt").getBoundingClientRect().height);
    ok(zmaat >= 44, "keuzerondjes van de ZFRR-lijst minstens 44 px hoog" + tag);
    await geenScroll("ZFRR-lijst");
    // Afschrijving en financiering (Stap 4).
    ok((await px.locator("label[for=depPct]").innerText()).includes("Nog onbekend"), "afschrijvingsveld is Nog onbekend zolang niets is ingevuld" + tag);
    await gaNaarStap(px, 4);
    ok(await px.locator("#hulp-afschr details").count() === 1 && !(await px.locator("#hulp-afschr details").evaluate(d => d.open)), "afschrijvinguitleg is native details en standaard dicht" + tag);
    await px.click("#hulp-afschr summary");
    const at = await px.locator("#hulp-afschr").innerText();
    ok(at.includes("Fiscale winst of cashflow") && at.includes("Rente en aflossing") && !at.includes("%"), "uitleg zonder percentage" + tag);
    await px.check('[data-hulp-focus="afschr.q2.weet_niet"]');
    ok((await uit("hulp-afschr-uitkomst")).includes("geen percentage in") || (await uit("hulp-afschr-uitkomst")).includes("vult geen percentage in"), "ontbrekend plan: de tool vult geen percentage in" + tag);
    ok(!(await px.locator('#hulp-afschr [data-hulp-act="gebruik"]').count()) && (await px.locator("#depPct").inputValue()) === "0", "geen Gebruik dit en depPct blijft 0" + tag);
    await geenScroll("afschrijving");
    // Stap 5: btw, bron van prijs en bezetting.
    // Pakket 3: de prijsbasis kies je in het veld (stap 5), met de keuze Dat weet ik nog niet; de hulp heeft geen eigen vraag daarover.
    await gaNaarStap(px, 5);
    await px.selectOption("#btwBasis", "onbekend");
    ok((await px.locator("#statusBtwBasis").innerText()).includes("Nog onbekend"), "btw: Dat weet ik nog niet geeft het statuslabel Nog onbekend naast het veld" + tag);
    await gaNaarStap(px, 6);
    ok((await px.locator("#btwPoort").innerText()).includes("Niet vastgesteld"), "btw: Nog onbekend sluit de fiscale bedragen met een melding" + tag);
    await heropen(px, "btw");
    ok(await px.locator("#hulp-btw fieldset").count() === 0 && (await uit("hulp-btw-uitkomst")).includes("prijsbasis onbekend"), "btw Nog onbekend: geen vragen, uitkomst Niet vastgesteld" + tag);
    await gaNaarStap(px, 5);
    await px.selectOption("#btwBasis", "excl");
    await gaNaarStap(px, 6);
    await heropen(px, "btw");
    ok(await px.locator("#hulp-btw fieldset").count() === 2 && await px.locator("#hulp-btw [data-hulp-focus^='btw.q1']").count() === 0, "bij exclusief btw verschijnen alleen de twee vragen over para-hôtellerie (geen vraag over de prijsbasis)" + tag);
    const bt = await px.locator("#hulp-btw").innerText();
    ok(bt.includes("85.000 euro") && bt.includes("93.500 euro") && bt.includes("37.500 euro") && bt.includes("eigen controle"), "franchise logies en diensten via token, met vermelding eigen controle" + tag);
    await gaNaarStap(px, 5);
    await px.selectOption("#btwBasis", "incl");
    ok((await px.locator("#btwBasis").inputValue()) === "incl", "btw: incl in het veld" + tag);
    await px.selectOption("#btwBasis", "excl");
    ok((await px.locator("label[for=prijsBron]").innerText()).includes("Nog onbekend") && (await px.locator("#mktResult").innerText()).includes("Bron van de prijsaanname"), "prijsbron is Nog onbekend en staat in het resultaat" + tag);
    await px.selectOption("#prijsBron", "aanname");
    ok((await px.locator("label[for=prijsBron]").innerText()).includes("Aanname"), "bron Aanname krijgt het label Aanname" + tag);
    await px.selectOption("#prijsBron", "eigen_historie");
    ok((await px.locator("label[for=prijsBron]").innerText()).includes("Door gebruiker bevestigd"), "bron Eigen ervaring: Door gebruiker bevestigd" + tag);
    await px.fill("#prijsNotitie", "Boekingen 2025 <b>x</b>");
    await px.click("#hulp-bezetting summary");
    ok(await px.locator("#hulp-bezetting input").count() === 0, "bezettingsuitleg heeft geen eigen vraag: de bron kies je in het veld" + tag);
    await px.selectOption("#bezettingBron", "vergelijking");
    ok((await px.locator("label[for=bezettingBron]").innerText()).includes("Door gebruiker bevestigd"), "bezettingsbron in het veld krijgt het label" + tag);
    const mt = await uit("mktResult");
    ok(mt.includes("Boekingen 2025 <b>x</b>") && await px.locator("#mktResult b", { hasText: "x" }).count() === 0, "notitie wordt als tekst getoond, niet als html" + tag);
    const prijsTxt = await px.locator("#hulp-prijs").innerText() + await px.locator("#hulp-bezetting").innerText();
    ok(!/\d/.test(prijsTxt.replace(/[Ss]tap \d/g, "").replace(/gelezen \d+ \w+ \d{4}/g, "").replace(/F\d{5}|vérifié \d+-\d+-\d{4}|\d{4}/g, "")), "geen enkel cijfer in de uitleg over prijs en bezetting" + tag);
    await geenScroll("Stap 5");
    await px.reload();
    const saved = await px.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY);
    ok(saved.marketing.prijsBron === "eigen_historie" && saved.marketing.bezettingBron === "vergelijking" && saved.hulp.notitie["marketing.prijsBron"] === "Boekingen 2025 <b>x</b>" && saved.hulp.antw["bezetting.q1"] === undefined, "bronnen en notitie opgeslagen, geen hulpantwoord" + tag);
    await gaNaarStap(px, 5);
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
  await gaNaarStap(p2, 3);
  ok((await p2.locator("#contextCard img, #strategieCard img, #reportKV img, #sideStatus img").count()) === 0, "geen img-element uit opgeslagen waarden");
  ok((await p2.locator("#storeNotice").innerText()).includes("Je eerdere gegevens zijn geladen; bevestig ze opnieuw"), "V1-melding zichtbaar");
  ok(JSON.parse(await p2.evaluate(k => localStorage.getItem(k), KEY)).schema === 4, "schemaversie 4 opgeslagen");
  await p2.reload();
  ok(!(await p2.locator("#storeNotice").isVisible()), "melding komt niet opnieuw");

  // 5. Reset vraagt bevestiging.
  let dialogs = 0;
  await gaNaarStap(p2, 0); // Reset staat in het blok Tussentijds opslaan op het voorblad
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
      document.querySelectorAll(".stap *,.project-dashboard *").forEach(e => {
        if (!vis(e)) return; const pn = e.closest(".stap"); if (pn && getComputedStyle(pn).display === "none") return;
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
    await gaNaarStap(px, 0);
    await px.click('[data-journey="explore"]');
    ok(!(await px.locator('details.hulp[data-hulp="c"]').evaluate(d => d.open)) && !(await px.locator('details.hulp[data-hulp="a"]').evaluate(d => d.open)), `${w}px: oriënterend ziet C en A dicht`);
    await gaNaarStap(px, 1);
    ok(await px.locator('#hulp-c summary').count() === 1 && await px.locator('#hulp-c [data-hulp-regel="c"]').count() === 1 && await px.locator('#hulp-c [data-hulp-regel="c"] button').count() === 0, `${w}px: compacte regel zonder eigen knop; één knop Help mij kiezen bij C`);
    await px.locator('#hulp-c summary').click();
    ok(await px.locator('details.hulp[data-hulp="c"]').evaluate(d => d.open) && !(await px.locator('details.hulp[data-hulp="a"]').evaluate(d => d.open)), `${w}px: knop opent C`);
    await gaNaarStap(px, 2);
    await px.locator('#hulp-a summary').click();
    await px.waitForFunction(() => document.querySelectorAll("details.hulp[open]").length === 1); // het toggle-event sluit de andere hulp asynchroon
    ok(await px.locator('details.hulp[data-hulp="a"]').evaluate(d => d.open) && !(await px.locator('details.hulp[data-hulp="c"]').evaluate(d => d.open)), `${w}px: A openen sluit C (één tegelijk)`);
    await gaNaarStap(px, 1);
    await px.locator('#hulp-c summary').click();
    await gaNaarStap(px, 0);
    ok((await px.locator("#dashOpen").innerText()).includes("Open beslissingen"), `${w}px: dashboard toont Open beslissingen`);
    await schoon("stap 1 (oriënterend)");
    // Toetsenbord: radio kiezen met de spatiebalk houdt de focus in het blok.
    await gaNaarStap(px, 1);
    const eerste = px.locator('#hulp-c input[type=radio]').first();
    await eerste.focus(); await px.keyboard.press("Space");
    ok(await px.evaluate(() => !!document.activeElement.closest("#hulp-c")), `${w}px: focus blijft in keuzehulp C na antwoord`);
    ok((await px.locator("#hulp-c-uitkomst").getAttribute("aria-live")) === "polite", `${w}px: uitkomstvlak is aria-live polite`);
    for (const t of [1, 2, 5, 6]) {
      await gaNaarStap(px, t);
      const nf = await px.locator(`#stap-${t} fieldset:visible`).count();
      for (let i = 0; i < Math.min(nf, 10); i++) { const f = px.locator(`#stap-${t} fieldset:visible`).nth(i); const k = await f.locator("input[type=radio]").count(); if (k) await f.locator("input[type=radio]").nth(Math.min(1, k - 1)).check({ force: true }); }
      const txt = await px.locator(`#stap-${t}`).innerText();
      ok(!/\b(meuble_non|meuble_classe|own_home|nog_niet|weet_niet|undefined|NaN|\[object)\b/.test(txt), `${w}px: geen ruwe waarden in ${t}`);
      await schoon(t + " (oriënterend)");
    }
    await gaNaarStap(px, 7);
    const rap = (await px.locator("#reportBesluit").innerText()) + " " + (await px.locator("#dossierLegenda").innerText());  // de legenda staat sinds pakket 5 vooraan in het dossier
    for (const lab of ["Feitelijk vastgesteld", "Door gebruiker bevestigd", "Aanname", "Voorgenomen", "Nog onbekend", "Niet van toepassing", "Niet in de berekening", "In de berekening"]) ok(rap.includes(lab), `${w}px: rapport bevat ${lab}`);
    ok(!/ecosysteem|corpus|—/.test(await px.locator("body").innerText()), `${w}px: geen ecosysteem, corpus of lange streepjes in de zichtbare tekst`);
    await schoon("rapport (oriënterend)");

    // Ervaren: begeleiding uit met het toetsenbord, direct invoeren, tabs doorlopen zonder uitleg te openen.
    await gaNaarStap(px, 0);
    await px.click('[data-journey="operate"]');
    ok(!(await px.locator('details.hulp[data-hulp="c"]').evaluate(d => d.open)), `${w}px: ervaren ziet de keuzehulp dicht`);
    ok(await px.locator('[data-hulp-regel]').count() > 0, `${w}px: ervaren ziet een compacte regel bij een open beslissing`);
    await gaNaarStap(px, 0);
    await px.locator("#hulpModus").focus(); await px.keyboard.press("Space");
    ok((await px.locator("details.hulp").count()) === 1 && (await px.locator("#hulp-zfrr details.hulp").count()) === 1 && (await px.evaluate(k => JSON.parse(localStorage.getItem(k)).hulp.modus, KEY)) === "uit", `${w}px: begeleiding uit verbergt alle keuzehulpen behalve de ZFRR-controlelijst (die is zelf de invoer) en bewaart de modus`);
    // Pakket 3: begeleiding uit verbergt alleen de uitleg, nooit het veld; de antwoorden in het geheugen blijven staan.
    await gaNaarStap(px, 1);
    ok(await px.locator("#residentie").isVisible() && await px.locator("#sociaal").isVisible(), `${w}px: begeleiding uit: de velden zelf blijven zichtbaar`);
    await gaNaarStap(px, 0);
    await px.locator("#hulpModus").focus(); await px.keyboard.press("Space");
    await gaNaarStap(px, 1);
    ok(await px.locator("#hulp-c input:checked").count() >= 1, `${w}px: begeleiding weer aan: het antwoord in het geheugen staat er nog`);
    await gaNaarStap(px, 0);
    await px.locator("#hulpModus").focus(); await px.keyboard.press("Space");
    await gaNaarStap(px, 1);
    await px.selectOption("#residentie", "fr"); await px.selectOption("#sociaal", "fr");
    await gaNaarStap(px, 2); await px.selectOption("#soort", "cdh"); await px.fill("#start", `${YR - 1}-03`);
    for (const t of [0, 1, 2, 3, 4, 5, 6, 7]) { await gaNaarStap(px, t); await schoon("stap " + t + " (ervaren, begeleiding uit)"); }
    // Open beslissing aanklikken met begeleiding uit: focus op het veld zelf.
    await gaNaarStap(px, 0);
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
    await gaNaarStap(px, 0);
    await px.click('[data-journey="explore"]');
    await gaNaarStap(px, 1);
    // Alle hulpen dicht; compacte regel met knop; knop opent en sluit de andere (één tegelijk).
    ok(await px.locator("details.hulp[open]").count() === 0, "alle hulpen standaard dicht" + tag);
    await gaNaarStap(px, 2);
    await px.locator('#hulp-a summary').click();
    await gaNaarStap(px, 1);
    await px.locator('#hulp-c summary').click();
    await px.waitForFunction(() => document.querySelectorAll("details.hulp[open]").length === 1); // het toggle-event sluit de andere hulp asynchroon
    ok(await px.locator("details.hulp[open]").count() === 1 && (await stand("c")).open, "één hulp tegelijk open" + tag);
    // Muis: native samenvatting openen en sluiten (a), dan eerste antwoord.
    await px.click("#hulp-c summary"); // sluit
    ok(!(await stand("c")).open, "samenvatting sluit" + tag);
    await gaNaarStap(px, 2);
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
    await gaNaarStap(px, 1);
    await px.focus("#hulp-c summary"); await px.keyboard.press("Enter"); await px.waitForTimeout(100);
    ok((await stand("c")).open && !(await stand("a")).open, "toetsenbord: Enter opent C en sluit A" + tag);
    await px.keyboard.press("Enter"); await px.waitForTimeout(50); await px.keyboard.press("Enter"); await px.waitForTimeout(50); // sluiten en heropenen
    ok((await stand("c")).open, "toetsenbord: heropend" + tag);
    await px.keyboard.press("Tab");
    await px.keyboard.press("Tab");
    // Stap 1 en 2 (zijstapkop is geen focusdoel); de focus staat nu op de eerste radio van C of daarvoor.
    await px.locator("#hulp-c input[type=radio]").first().focus();
    await px.keyboard.press("Space");
    await px.waitForTimeout(150);
    st = await stand("c");
    ok(st.open && st.inHulp && st.tag === "INPUT", "toetsenbord: eerste antwoord laat de hulp open met focus in de hulp" + tag);
    // Pakket 3: geen zijstap meer; de uitleg staat bij het veld, zonder terugweg en zonder Neem over.
    const ct = await px.locator("#hulp-c details").textContent();
    ok(!ct.includes("Zijstap") && !ct.includes("Terug naar") && !ct.includes("Neem over") && await px.locator("#hulp-c .hulp-terug").count() === 0, "geen zijstap, geen terugweg en geen Neem over: de uitleg staat bij het veld" + tag);
    ok(ct.includes("Je antwoorden hier worden niet opgeslagen"), "korte regel: antwoorden worden niet opgeslagen, het veld verandert pas na Gebruik dit" + tag);
    await geenOverloop(" met open hulp" + tag);
    // Geen startantwoord en geen banner meer: het veld is de enige invoerplek.
    await px.selectOption("#sociaal", "eea");
    await px.locator('#hulp-d summary').first().click();
    if (!(await stand("d")).open) await px.click("#hulp-d summary");
    ok(!(await px.locator("#hulp-d").innerText()).includes("Je hebt dit al ingevuld") && await px.locator("#hulp-d input:checked").count() === 0, "hulp D leest het ingevulde veld niet in: geen banner, geen voorgevinkt antwoord" + tag);
    await gaNaarStap(px, 5);
    await px.selectOption("#btwBasis", "incl");
    await gaNaarStap(px, 6);
    await px.click("#hulp-btw summary"); await px.waitForTimeout(150);
    ok(await px.locator('[data-hulp-focus^="btw.q1"]').count() === 0 && (await px.locator("#hulp-btw").innerText()).includes("blijven"), "btw-hulp heeft geen vraag over de prijsbasis (het veld is de keuze) en legt incl uit" + tag);
    // Reset met melding: sociaal regime kiezen, startmaand wijzigen.
    await gaNaarStap(px, 6);
    await px.selectOption("#socialMode", "micro");
    await gaNaarStap(px, 2);
    await px.fill("#start", `${YR}-02`);
    await gaNaarStap(px, 6);
    const rm = px.locator("#resetSocialMode");
    ok(await rm.isVisible() && (await rm.innerText()).includes("teruggezet omdat je de startmaand wijzigde; kies opnieuw") && !/micro\b(?!-)|patrimoine|unknown/.test(await rm.innerText()), "melding bij teruggevallen sociaal regime, zonder ruwe waarde" + tag);
    await rm.locator("button").click();
    ok((await stand("d2")).open && await px.evaluate(() => document.activeElement.getAttribute("data-hulp-focus")) === "d2.summary", "knop in de melding opent de hulp en geeft de samenvatting focus" + tag);
    // Startjaar: tegenstrijdigheid met knop, alleen op klik.
    await gaNaarStap(px, 2);
    const sj = px.locator("#startConflict");
    ok(await sj.isVisible() && (await px.inputValue("#startjaar")) === "nee", "startjaar: melding in Stap 2 en het veld is niet stil gewijzigd" + tag);
    await sj.locator("button").click();
    ok((await px.inputValue("#startjaar")) === "start" && !(await sj.isVisible()) && await px.evaluate(() => document.activeElement.id) === "start", "startjaar: knop zet het startjaar en laat de melding verdwijnen" + tag);
    await gaNaarStap(px, 2);
    await px.fill("#start", `${YR - 1}-03`);
    await gaNaarStap(px, 2);
    const sw = px.locator("#startjaarWarn");
    ok(await sw.isVisible() && (await sw.locator("button").innerText()).includes("Zet startjaar op"), "startjaar: knop ook in Stap 2" + tag);
    await sw.locator("button").click();
    ok((await px.inputValue("#startjaar")) === "na" && !(await sw.isVisible()), "startjaar: Stap 2 zet het jaar na het startjaar" + tag);
    // Open beslissingen: lijst in stapvolgorde met stapkoppen, geen tabvorm, geen overloop.
    const chips = await px.evaluate(() => [...document.querySelectorAll("#dashOpen button.chip")].map(b => ({ tab: Number(b.dataset.gaStap), tekst: b.innerText, radius: getComputedStyle(b).borderRadius, br: b.getBoundingClientRect().right, ww: document.documentElement.clientWidth })));
    ok(chips.length >= 3 && chips.every((c, i) => i === 0 || c.tab >= chips[i - 1].tab), "chips in stapvolgorde" + tag);
    ok(chips.every(c => /Stap \d/.test(c.tekst)) && chips.every(c => c.radius === "0px") && chips.every(c => c.br <= c.ww), "chips noemen de stap, zijn geen tabvorm en lopen niet over" + tag);
    await gaNaarStap(px, 0);
    ok((await px.locator("#dashOpen h3.dash-stapkop").count()) >= 2, "kleine stapkoppen" + tag);
    await geenOverloop(" op het dashboard" + tag);
    ok(err14.length === 0, "geen scriptfouten" + tag + ": " + err14.join("; "));
    await cx.close();
  }

  // 9. Keurder-scenario btw: veld Dat weet ik nog niet, begeleiding uit, daarna het veld zelf zetten.
  {
    const cx = await browser.newContext({ viewport: { width: 1100, height: 900 }, locale: "nl-NL" });
    const px = await cx.newPage(); px.setDefaultTimeout(5000);
    const errb = []; px.on("pageerror", e => errb.push(String(e)));
    await px.route(/^(?!file:)/, r => r.abort());
    await px.goto(url.href);
    await gaNaarStap(px, 5);
    await px.selectOption("#btwBasis", "onbekend");
    await gaNaarStap(px, 0);
    await px.locator("#hulpModus").focus(); await px.keyboard.press("Space");
    ok((await px.locator("details.hulp").count()) === 1 && (await px.locator("#hulp-btw details").count()) === 0 && await px.locator("#btwBasis").count() === 1, "btw-scenario: begeleiding uit, uitleg onzichtbaar (alleen de ZFRR-invoerlijst blijft), het veld blijft");
    const reden = "niet bekend of prijzen en omzet incl. of excl. btw zijn";
    const poortTekst = async () => { await gaNaarStap(px, 6); const x = await px.locator("#stap-6").innerText(); await gaNaarStap(px, 5); return x; };
    ok((await poortTekst()).includes(reden), "btw-scenario: poort dicht door Dat weet ik nog niet in het veld");
    await gaNaarStap(px, 0);
    ok((await px.locator("#dashOpen").innerText()).includes("Btw: prijsbasis"), "btw-scenario: Open beslissingen toont Btw: prijsbasis bij begeleiding uit");
    await px.locator('#dashOpen button.chip[data-ga-veld="btwBasis"]').click();
    ok(await px.locator("#stap-5").isVisible() && await px.evaluate(() => document.activeElement.id) === "btwBasis", "btw-scenario: link gaat naar stap 5 (omzet) en het veld btwBasis");
    await gaNaarStap(px, 5);
    await px.selectOption("#btwBasis", "incl");
    await gaNaarStap(px, 6);
    const t6 = await poortTekst();
    ok(!t6.includes(reden) && t6.includes("Omzet incl. btw is niet omgerekend"), "btw-scenario: incl blokkeert met eigen reden");
    await gaNaarStap(px, 5);
    await px.selectOption("#btwBasis", "excl");
    const poortDicht = !(await poortTekst()).includes(reden);
    await gaNaarStap(px, 0);
    ok(poortDicht && !(await px.locator("#dashOpen").innerText()).includes("Btw: prijsbasis"), "btw-scenario: eigen keuze excl opent de poortreden en sluit de open beslissing");
    ok(errb.length === 0, "btw-scenario: geen scriptfouten: " + errb.join("; "));
    await cx.close();
  }

  ok(errors.length === 0 && errors2.length === 0, "geen scriptfouten: " + errors.concat(errors2).join("; "));

  // 10b. Pakket 3: precies één bewerkbare invoerplek per beslissing. De hulp zelf heeft geen veld dat hetzelfde vraagt (geen select, geen getal, geen tekst) en geen vraag met dezelfde tekst als het veld.
  for (const [w, h] of [[1280, 900], [390, 844]]) {
    const cx = await browser.newContext({ viewport: { width: w, height: h }, locale: "nl-NL" });
    const px = await cx.newPage(); px.setDefaultTimeout(5000);
    const err15 = []; px.on("pageerror", e => err15.push(String(e)));
    await px.route(/^(?!file:)/, r => r.abort());
    await px.goto(url.href);
    await px.evaluate(([key]) => localStorage.setItem(key, JSON.stringify({ schema: 4,
      context: { residentie: "fr", sociaal: "fr", soort: "meuble", classificatie: "geclassificeerd", activiteit: "meuble_classe", start: "2024-12" },
      project: {}, financials: {}, tax: { householdScope: "yes", btwBasis: "excl" }, marketing: {}, hulp: { antw: {}, status: {}, notitie: {}, modus: "auto" } })), [KEY]);
    await px.reload();
    const tag = ` (pakket 3, ${w}px)`;
    // [stap, hulp, veld]
    const rijen = [[1, "c", "residentie"], [1, "d", "sociaal"], [2, "a", "soort"], [2, "b", "classificatie"], [5, "prijs", "prijsBron"], [5, "bezetting", "bezettingBron"], [6, "d2", "socialMode"], [6, "e", "verhuurStatus"], [6, "f", "regime"], [5, "btw", "btwBasis", 6]];
    for (const [stap, hulp, veld, hulpStap = stap] of rijen) {
      await gaNaarStap(px, stap);
      const label = (await px.locator(`label[for=${veld}]`).first().innerText()).replace(/\s+/g, " ").replace(/\s*(Feitelijk vastgesteld|Door gebruiker bevestigd|Aanname|Voorgenomen|Nog onbekend|Niet van toepassing).*$/, "").trim();
      ok(await px.locator(`#${veld}:visible`).count() === 1, `beslissing ${hulp}: het veld ${veld} staat één keer zichtbaar in stap ${stap}` + tag);
      await gaNaarStap(px, hulpStap);
      if (!(await px.locator(`#hulp-${hulp} details`).count())) continue;
      await heropen(px, hulp);
      const eigen = await px.locator(`#hulp-${hulp} select, #hulp-${hulp} textarea, #hulp-${hulp} input:not([type=radio])`).count();
      ok(eigen === 0, `hulp ${hulp}: geen tweede bewerkbaar veld (select, tekst of getal) naast ${veld}` + tag);
      const legends = await px.locator(`#hulp-${hulp} legend`).allInnerTexts();
      ok(legends.every(l => !l.toLowerCase().includes(label.toLowerCase().slice(0, 25))), `hulp ${hulp}: geen vraag met dezelfde tekst als het veld (${label.slice(0, 30)})` + tag);
      await px.click(`#hulp-${hulp} summary`);
    }
    // Het veld en de hulp staan in dezelfde stap, het veld vóór de uitleg (de uitleg staat eronder).
    await gaNaarStap(px, 5);
    const volgorde = await px.evaluate(() => { const a = document.getElementById("btwBasis"), b = document.getElementById("bezettingBron"), c = document.getElementById("hulp-prijs"); return [a.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING ? 1 : 0, !!document.getElementById("stap-5").contains(c)]; });
    ok(volgorde[1] === true, "de prijsuitleg staat in dezelfde stap als het prijsveld" + tag);
    ok(err15.length === 0, "geen scriptfouten" + tag + ": " + err15.join("; "));
    await cx.close();
  }

  // 11. Pakket 1 (schil): voorblad, stappennavigatie, hashroute en focus op 1280 en 390 px.
  for (const [w, h] of [[1280, 900], [390, 844]]) {
    const cx = await browser.newContext({ viewport: { width: w, height: h }, locale: "nl-NL" });
    const px = await cx.newPage(); px.setDefaultTimeout(5000);
    const erq = []; px.on("pageerror", e => erq.push(String(e)));
    await px.route(/^(?!file:)/, r => r.abort());
    await px.goto(url.href);
    const tag = ` (stappen, ${w}px)`;
    const huidig = () => px.evaluate(() => [...document.querySelectorAll("section.stap")].filter(e => !e.hidden).map(e => e.id));
    const geenOverloop = async l => ok(await px.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), "geen horizontale scroll" + l);
    ok(JSON.stringify(await huidig()) === '["stap-0"]', "start op het voorblad" + tag);
    const v0 = await px.locator("#stap-0").innerText();
    for (const t of ["Tussentijds opslaan", "Begin met stap 1", "Wat wil je bereiken?", "Waar sta je?"]) ok(v0.includes(t), "voorblad bevat " + t + tag);
    ok(/lokale opslag van je eigen browser/i.test(v0) && !/browsercache|je cache/i.test(v0), "opslag heet lokale opslag, niet cache" + tag);
    ok(await px.locator("#stapSchema li").count() === 7, "schema met zeven stappen" + tag);
    await geenOverloop(" op het voorblad" + tag);
    if (w < 700) {
      ok(await px.locator("#barBtn").isVisible() && !(await px.locator("#nav").isVisible()), "smal: balk met Stappen-knop, navigatie dicht" + tag);
      ok((await px.getAttribute("#barBtn", "aria-expanded")) === "false", "knop meldt dicht" + tag);
      await px.click("#barBtn");
      ok((await px.getAttribute("#barBtn", "aria-expanded")) === "true" && await px.locator("#nav").isVisible(), "knop opent de navigatie" + tag);
      await px.keyboard.press("Escape");
      ok(!(await px.locator("#nav").isVisible()) && (await px.getAttribute("#barBtn", "aria-expanded")) === "false", "Escape sluit de navigatie" + tag);
      ok(await px.evaluate(() => { const b = document.getElementById("barBtn").getBoundingClientRect(); return b.height >= 44 && b.width >= 44; }), "Stappen-knop is minstens 44 px" + tag);
    } else {
      ok(await px.locator("#nav").isVisible() && !(await px.locator("#barBtn").isVisible()), "breed: zijbalk zichtbaar, geen balk" + tag);
    }
    await px.click("#btnBegin");
    ok(JSON.stringify(await huidig()) === '["stap-1"]' && (await px.evaluate(() => location.hash)) === "#stap-1", "Begin met stap 1 opent stap 1 met hash" + tag);
    ok(await px.evaluate(() => document.activeElement.id) === "stap-1-kop", "focus staat op de kop van stap 1" + tag);
    await gaNaarStap(px, 5);
    ok((await px.evaluate(() => location.hash)) === "#stap-5" && await px.evaluate(() => document.activeElement.id) === "stap-5-kop", "vrije sprong naar stap 5 zet hash en focus" + tag);
    ok(await px.locator('#nav [aria-current="step"]').count() === 1 && (await px.getAttribute('#nav [data-stap="5"]', "aria-current")) === "step", "aria-current alleen op stap 5" + tag);
    const icoon = await px.locator("#navList li").evaluateAll(l => l.map(e => e.innerText));
    ok(icoon.length === 8 && icoon.every(t => /[\u2713\u25BA\u25CB!]/.test(t) || t.length > 0), "acht items in de navigatie" + tag);
    await px.goBack();
    ok(JSON.stringify(await huidig()) === '["stap-1"]', "terugknop gaat naar de vorige stap" + tag);
    await px.goto(url.href + "#stap-4");
    ok(JSON.stringify(await huidig()) === '["stap-4"]', "hash #stap-4 bij laden opent stap 4" + tag);
    await px.evaluate(() => { location.hash = "#stap-6"; });
    await px.waitForFunction(() => !document.getElementById("stap-6").hidden);
    ok(JSON.stringify(await huidig()) === '["stap-6"]', "hashwijziging opent stap 6" + tag);
    await px.evaluate(() => { location.hash = "#onzin"; });
    ok(JSON.stringify(await huidig()) === '["stap-6"]', "onbekende hash laat de stap staan" + tag);
    await geenOverloop(" in stap 6" + tag);
    ok(erq.length === 0, "geen scriptfouten" + tag + ": " + erq.join("; "));
    await cx.close();
  }
  // Stapkaders (pakket 2): Ja bevestigt en gaat door, een wijziging zet terug met één melding, Wijzig geeft focus; op 1280 en 390 px.
  for (const [w, tag] of [[1280, " (1280 px)"], [390, " (390 px)"]]) {
    const cx = await browser.newContext({ viewport: { width: w, height: 900 }, locale: "nl-NL" });
    const px = await cx.newPage(); px.setDefaultTimeout(5000);
    const erk = []; px.on("pageerror", e => erk.push(String(e)));
    await px.route(/^(?!file:)/, r => r.abort());
    await px.goto(url.href);
    await gaNaarStap(px, 1);
    ok(await px.locator("#stapSamenv-1").isVisible() && (await px.locator("#stap-1 h2", { hasText: "Dit gaan we doen" }).count()) === 1 && (await px.locator("#stap-1 h2", { hasText: "Klopt dit?" }).count()) === 1, "stap 1: Dit gaan we doen, Dit hebben we gedaan en Klopt dit?" + tag);
    const grootte = await px.evaluate(() => ["stapJa-1", "stapWijzig-1"].map(i => { const r = document.getElementById(i).getBoundingClientRect(); return [r.width, r.height]; }));
    ok(grootte.every(([bw, bh]) => bw >= 44 && bh >= 44), "Ja en Wijzig zijn minstens 44 px" + tag);
    await px.selectOption("#residentie", "fr"); await px.selectOption("#sociaal", "fr");
    await px.click("#stapJa-1");
    await px.waitForFunction(() => !document.getElementById("stap-2").hidden);
    ok((await px.evaluate(() => document.activeElement.id)) === "stap-2-kop", "Ja gaat naar stap 2 met focus op de kop" + tag);
    ok(JSON.parse(await px.evaluate(k => localStorage.getItem(k), KEY)).stappen.bevestigd[1] !== "", "bevestiging van stap 1 opgeslagen" + tag);
    await gaNaarStap(px, 1);
    ok((await px.locator("#stapBevStatus-1").innerText()).startsWith("Je hebt deze stap bevestigd"), "stap 1 toont de bevestiging" + tag);
    await px.selectOption("#residentie", "non");
    ok(await px.locator("#stapMelding-1").isVisible() && (await px.locator("#stapMelding-1").innerText()).includes("Je hebt fiscale residentie gewijzigd na je bevestiging"), "wijziging zet terug met een zichtbare melding" + tag);
    await px.selectOption("#sociaal", "eea");
    ok((await px.locator("#stapMelding-1 strong").count()) === 1, "nog steeds één melding" + tag);
    await px.click("#stapMelding-1 button");
    ok((await px.evaluate(() => document.activeElement.id)) === "residentie", "de knop in de melding gaat terug naar het veld" + tag);
    await px.click("#stapWijzig-1");
    ok((await px.evaluate(() => document.activeElement.id)) === "residentie", "Wijzig zet de focus op het eerste veld" + tag);
    await px.click("#stapJa-1");
    await gaNaarStap(px, 1);
    ok(!(await px.locator("#stapMelding-1").isVisible()), "opnieuw bevestigen haalt de melding weg" + tag);
    ok(!(await px.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)), "geen horizontale scroll in stap 1" + tag);
    ok(erk.length === 0, "geen scriptfouten" + tag + ": " + erk.join("; "));
    await cx.close();
  }
  // Pakket 5: het dossier (stap 7) op 1280 en 390 px met schermafdruk, Kopieer als tekst (met en zonder klembord) en de printweergave.
  {
    const VOL = {"schema":4,"journey":"","context":{"residentie":"fr","sociaal":"fr","activiteit":"meuble_classe","soort":"meuble","classificatie":"geclassificeerd","start":"2024-12","groep8":"no","adres":"test","commune":"Sarlat","insee":"24520","dep":"","confirmedAddress":"test"},"project":{"unitCount":1,"pax":4,"kamers":2,"badkamers":1,"jaarrond":"mixed","eigenGebruik":0,"zwembad":"no","ev":"no","toeg":"no","huisdieren":"no","strategieNote":"Mooie gîte","confirmed":"yes"},"financials":{"purchase":200000,"purchaseCosts":0,"reserve":0,"capexRenov":20000,"capexMeubilair":0,"capexApp":0,"capexZwembad":0,"opexEnergie":1000,"opexInternet":0,"opexVerz":0,"opexSchoon":0,"opexOnderhoud":0,"opexAdmin":0,"opexCFE":0,"opexOverig":0,"finEigen":0,"finLening":100000,"finRente":3,"finJaren":20,"confirmed":"yes","opexStatus":{},"opexBasis":{}},"tax":{"omzet":20000,"regime":"reel","omzetBron":"mid","kanaalKosten":0,"socialMode":"patrimoine","householdScope":"yes","otherIncome":null,"omzetVorig":10000,"omzetVorig2":null,"zfrrOk":"no","zfrrDiensten":"no","zfrrVoorwaarden":"unknown","zfrrYear":1,"zfrrConfirmedV2":false,"startjaar":"nee","status":"lmnp","huurwaardeNacht":null,"btwBasis":"excl","depPct":0,"worldIncome":0},"marketing":{"shareAirbnb":100,"feeAirbnb":10,"shareBooking":0,"feeBooking":15,"shareDirect":0,"feeDirect":2,"avgPrice":100,"cleaningPerStay":0,"occLow":20,"occMid":40,"occHigh":60,"avgStayNights":5,"blockDays":0,"prijsBron":"","bezettingBron":"","confirmed":"yes"},"hulp":{"antw":{},"status":{"context.soort":"bevestigd","context.classificatie":"bevestigd"},"notitie":{},"eerder":{},"modus":"auto"},"stappen":{"bevestigd":{"1":"","2":"","6":""}}};
    for (const [w, h] of [[1280, 900], [390, 800]]) {
      const cx = await browser.newContext({ viewport: { width: w, height: h }, locale: "nl-NL", permissions: ["clipboard-read", "clipboard-write"] });
      await cx.addInitScript(([k, v]) => { try { if (!localStorage.getItem(k)) localStorage.setItem(k, v); } catch (e) {} }, [KEY, JSON.stringify(VOL)]);
      const px = await cx.newPage();
      const erk = []; px.on("pageerror", e => erk.push(String(e)));
      await px.route(/^(?!file:)/, r => r.abort());
      await px.goto(url.href + "#stap-7");
      const tag = ` (dossier, ${w}px)`;
      ok(await px.locator("#stap-7").isVisible() && await px.locator("#report h2").first().isVisible(), "dossier zichtbaar" + tag);
      ok(!(await px.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)), "geen horizontale scroll" + tag);
      ok((await px.locator("#report").innerText()).includes("€ 14.600"), "bedrag uit de invoer staat in het dossier" + tag);
      // V18: elk bijschrift (caption) van een dossiertabel of stap 6-tabel is niet smaller dan de tabel en niet hoger dan een paar regels (op 390 px kromp het tot 13 px).
      const meetCaptions = async sel => px.evaluate(s => [...document.querySelectorAll(s)].filter(t => t.offsetParent !== null && t.querySelector("caption")).map(t => { const c = t.querySelector("caption").getBoundingClientRect(), q = t.getBoundingClientRect(); return { cap: t.querySelector("caption").textContent.slice(0, 30), w: c.width, h: c.height, tw: q.width }; }), sel);
      const capsDos = await meetCaptions("#report table");
      ok(capsDos.length >= 5 && capsDos.every(c => c.w >= c.tw - 4 && c.h < 120), "alle bijschriften in het dossier hebben volle breedte" + tag + ": " + JSON.stringify(capsDos.filter(c => !(c.w >= c.tw - 4 && c.h < 120))));
      await gaNaarStap(px, 6);
      const capsS6 = await meetCaptions("#stap-6 table");
      ok(capsS6.length >= 1 && capsS6.every(c => c.w >= c.tw - 4 && c.h < 120), "alle bijschriften in stap 6 hebben volle breedte" + tag + ": " + JSON.stringify(capsS6));
      await gaNaarStap(px, 7);
      const kn = await px.evaluate(() => ["btnPrint", "btnKopieer"].map(i => { const r = document.getElementById(i).getBoundingClientRect(); return [r.width, r.height]; }));
      ok(kn.every(([bw, bh]) => bw >= 44 && bh >= 44), "Print en Kopieer zijn minstens 44 px" + tag);
      if (process.env.DOSSIER_SCHERMAFDRUK) await px.screenshot({ path: `${process.env.DOSSIER_SCHERMAFDRUK}/dossier-${w}.png`, fullPage: true });
      // Open beslissing in het dossier springt naar de stap van het veld.
      const chip = px.locator("#report .dos-open .chip").first();
      if (await chip.count()) { await chip.click(); ok(!(await px.locator("#stap-7").isVisible()), "chip in Waar sta je gaat naar de stap van de beslissing" + tag); await gaNaarStap(px, 7); }
      // Kopieer met klembord.
      await px.click("#btnKopieer");
      await px.waitForFunction(() => document.getElementById("kopieerMelding").textContent.includes("Gekopieerd"));
      const kb = await px.evaluate(() => navigator.clipboard.readText());
      ok(kb.startsWith("# GîteKompas – Van eerste idee tot succesvolle exploitatie") && kb.includes("€ 14.600") && !(await px.locator("#kopieerVal").isVisible()), "Kopieer als tekst zet de markdown op het klembord en meldt Gekopieerd" + tag);
      // Klembord geweigerd: tekstvak met de tekst.
      await px.evaluate(() => { Object.defineProperty(navigator, "clipboard", { value: { writeText: () => Promise.reject(new Error("geweigerd")) }, configurable: true }); });
      await px.click("#btnKopieer");
      await px.waitForFunction(() => !document.getElementById("kopieerVal").hidden);
      ok((await px.inputValue("#kopieerTekst")).includes("# GîteKompas") && (await px.locator("#kopieerMelding").innerText()).includes("Kopieer de tekst hieronder"), "geweigerd klembord: tekstvak met de markdown" + tag);
      // Printweergave: alleen het dossier.
      await px.emulateMedia({ media: "print" });
      const vis = await px.evaluate(() => ["nav", "bar", "btnPrint", "btnKopieer", "stap-7-kop", "kopieerVal"].map(i => { const e = document.getElementById(i); return e ? getComputedStyle(e).display !== "none" && e.offsetParent !== null : false; }));
      ok(vis.every(v => !v), "print verbergt navigatie, balk, knoppen en kop" + tag + ": " + vis);
      ok(await px.locator("#report").isVisible() && !(await px.locator("#stap-0").isVisible()), "print toont alleen het dossier" + tag);
      const pdf = await px.pdf({ format: "A4", printBackground: true });
      ok(pdf.length > 5000 && pdf.slice(0, 4).toString() === "%PDF", "pdf van het dossier" + tag);
      if (process.env.DOSSIER_SCHERMAFDRUK) await px.screenshot({ path: `${process.env.DOSSIER_SCHERMAFDRUK}/dossier-print-${w}.png`, fullPage: true });
      await px.emulateMedia({ media: "screen" });
      ok(erk.length === 0, "geen scriptfouten" + tag + ": " + erk.join("; "));
      await cx.close();
    }
  }
  // V18: stap 7 en dashboard bij een dichte fiscale poort (btw incl.): geen compleet, geen geen-open-beslissingen, banner niet Alle invoer bevestigd; op 390 en 1280 px.
  {
    const VOL = JSON.parse(src18Vol);
    VOL.tax.btwBasis = "incl";
    for (const [w, h] of [[1280, 900], [390, 800]]) {
      const cx = await browser.newContext({ viewport: { width: w, height: h }, locale: "nl-NL" });
      await cx.addInitScript(([k, v]) => { try { if (!localStorage.getItem(k)) localStorage.setItem(k, v); } catch (e) {} }, [KEY, JSON.stringify(VOL)]);
      const px = await cx.newPage();
      await px.route(/^(?!file:)/, r => r.abort());
      await px.goto(url.href);
      const tag = ` (poort dicht, ${w}px)`;
      if (w < 720 && !(await px.locator("#nav").isVisible())) await px.click("#barBtn");
      const nav7 = await px.locator('#nav [data-stap="7"]').innerText();
      ok(!/compleet\b/.test(nav7.replace("nog niet compleet", "")) && /nog niet volledig|nog niet compleet/.test(nav7), "stap 7 in de navigatie zegt niet compleet" + tag + ": " + nav7.replace(/\n/g, " "));
      await gaNaarStap(px, 0);
      const dash = await px.locator("#dashOpen").innerText();
      ok(/Dossier: nog niet volledig, \d+ (open beslissing|reden)/.test(dash) && !/geen onbekende of voorgenomen/.test(dash), "dashboard zegt Dossier: nog niet volledig" + tag + ": " + dash.replace(/\n/g, " ").slice(0, 120));
      const link = px.locator('#dashOpen [data-ga-stap="5"]').first();
      ok(await link.count() === 1, "dashboard heeft een link naar stap 5" + tag);
      await link.click();
      ok(await px.locator("#stap-5").isVisible(), "de link opent stap 5" + tag);
      await gaNaarStap(px, 7);
      const rep = await px.locator("#report").innerText();
      ok(!rep.includes("Alle invoer bevestigd") && rep.includes("Dossier: nog niet volledig"), "dossierbanner: niet Alle invoer bevestigd" + tag);
      if (process.env.DOSSIER_SCHERMAFDRUK) { await px.screenshot({ path: `${process.env.DOSSIER_SCHERMAFDRUK}/poort-dicht-stap7-${w}.png`, fullPage: true }); }
      await cx.close();
    }
  }
} finally {
  await browser.close();
}
console.log("GîteKompas browser: " + n + " controles geslaagd.");
