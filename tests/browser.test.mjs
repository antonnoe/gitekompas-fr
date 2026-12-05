// Echte-browsertest met Playwright (Chromium): laden, invullen, rapport zonder invoer, localStorage met XSS-payload, reset.
// Lokaal draaien: node tests/browser.test.mjs  (vereist het pakket "playwright" met een Chromium-installatie; zie CLAUDE.md).
// Zonder netwerk: alle externe verzoeken (lettertypen, adreszoeker) worden afgebroken; de pagina wordt als bestand geladen.
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const url = new URL("../index.html", import.meta.url);
const KEY = "gitekompas_v1";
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
  await page.selectOption("#activiteit", "meuble_classe");
  await page.fill("#start", "2026-07");
  ok((await page.locator("#qualityLabel").innerText()).trim() === "30/100", "Tab 1 met Onbekend geeft 30/100");

  // Project, kosten, marketing en omzetbron; startjaar 2026-07: 184 dagen, 30% van 184 = 55 nachten x 100 = 5.500.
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
  await page.selectOption("#startjaar", "start");
  const dash = await page.locator("#dashMetrics").innerText();
  ok(dash.includes("5.500"), "startjaar-omzet 5.500 in het dashboard: " + dash.replace(/\n/g, " "));
  ok((await page.locator("#startjaarWarn").isVisible()) === false, "geen startjaarwaarschuwing bij consistente invoer");
  await page.selectOption("#startjaar", "nee");
  ok(await page.locator("#startjaarWarn").isVisible(), "waarschuwing bij tegenstrijdige invoer");
  ok((await page.locator("#startjaar").inputValue()) === "nee", "veld niet stilzwijgend gewijzigd");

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
  ok(JSON.parse(await p2.evaluate(k => localStorage.getItem(k), KEY)).schema === 2, "schemaversie 2 opgeslagen");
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

  ok(errors.length === 0 && errors2.length === 0, "geen scriptfouten: " + errors.concat(errors2).join("; "));
} finally {
  await browser.close();
}
console.log("GîteKompas browser: " + n + " controles geslaagd.");
