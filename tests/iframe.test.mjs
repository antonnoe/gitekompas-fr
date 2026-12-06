// Iframe-integratietest (Playwright, Chromium): de tool als iframe van 390 en 1280 px breed op een gastpagina.
// Draaien: node tests/iframe.test.mjs (vereist playwright; zie CLAUDE.md). Externe verzoeken worden afgebroken.
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const root = fileURLToPath(new URL("../", import.meta.url));
const html = fs.readFileSync(fileURLToPath(new URL("../index.html", import.meta.url)), "utf8");
let n = 0;
const ok = (v, m) => { n++; if (!v) throw new Error("FOUT: " + m); };

// Statische eisen aan inbedden: geen CSP of X-Frame-Options in de pagina, geen vh-hoogtes, geen frame-busting, externe links met noopener.
ok(!/http-equiv=["']?(content-security-policy|x-frame-options)/i.test(html), "geen CSP- of X-Frame-Options-meta in de pagina");
ok(!fs.existsSync(fileURLToPath(new URL("../vercel.json", import.meta.url))), "geen vercel.json met headers");
ok(!/\b\d+(\.\d+)?d?vh\b/.test(html), "geen vh-eenheden (geen vaste viewporthoogte die afkapt)");
ok(!/top\.location|parent\.location/.test(html), "geen frame-busting");
ok((html.match(/postMessage/g) || []).length === 1 && /W\.parent\.postMessage\(m,"\*"\)/.test(html), "postMessage alleen op één plek, naar de ouder, met het bericht uit stuurBericht");
for (const m of html.matchAll(/<a\b[^>]*target="_blank"[^>]*>/g)) ok(/rel="[^"]*noopener/.test(m[0]), "target=_blank heeft rel=noopener: " + m[0].slice(0, 80));
ok(!/window\.open\(/.test(html), "geen window.open zonder noopener");

// Lokale server: een sandbox-iframe zonder allow-same-origin krijgt een opaque origin en kan geen file://-bestanden laden; via http werkt dat zoals in het echt.
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".woff2": "font/woff2", ".json": "application/json" };
const server = http.createServer((q, r) => {
  const rel = decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html";
  const f = path.join(root, rel);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "content-type": types[path.extname(f)] || "application/octet-stream", "access-control-allow-origin": "*" });
  r.end(fs.readFileSync(f));
});
await new Promise(res => server.listen(0, "127.0.0.1", res));
const base = "http://127.0.0.1:" + server.address().port;
const toolUrl = base + "/index.html";
const local = u => u.startsWith(base) || u.startsWith("file:");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gk-iframe-"));
const TOOL_ORIGIN = new URL(toolUrl).origin;
// De gastpagina doet wat de ouderpagina op Infofrankrijk doet: alleen berichten van de origin van de tool, bron "gitekompas", en de iframe-hoogte zetten.
const host = (w, sandbox) => {
  const f = path.join(dir, "host-" + w + (sandbox ? "-sb" : "") + ".html");
  const luister = sandbox ? "" : `<script>
  var fr = document.getElementById("gk"); window.__msgs = []; window.__hoogte = null; window.__boven = 0;
  window.addEventListener("message", function (e) {
    if (e.origin !== ${JSON.stringify(TOOL_ORIGIN)} || e.source !== fr.contentWindow) return;
    var d = e.data; if (!d || d.bron !== "gitekompas") return;
    window.__msgs.push(d);
    if (d.type === "hoogte" && typeof d.hoogte === "number" && d.hoogte > 0) { window.__hoogte = d.hoogte; fr.style.height = d.hoogte + "px"; }
    if (d.type === "boven") window.__boven++;
  });
  </script>`;
  fs.writeFileSync(f, `<!doctype html><meta charset="utf-8"><body style="margin:0"><iframe id="gk" src="${toolUrl}" title="GîteKompas" style="border:0;width:${w}px;height:700px"${sandbox ? ' sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"' : ""}></iframe>${luister}</body>`);
  return "file://" + f;
};
// Naar een stap via de navigatie in het iframe (op een smal scherm eerst de Stappen-knop).
const gaNaarStap = async (fr, nr) => {
  const bar = fr.locator("#barBtn");
  if (await bar.isVisible() && (await bar.getAttribute("aria-expanded")) !== "true") await bar.click();
  await fr.locator(`#nav [data-stap="${nr}"]`).click();
};
const browser = await chromium.launch();
try {
  for (const w of [390, 1280]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 800 }, locale: "nl-NL", isMobile: w < 500, hasTouch: w < 500 });
    const page = await ctx.newPage(); page.setDefaultTimeout(8000);
    const errs = []; page.on("pageerror", e => errs.push(String(e)));
    await page.route(/.*/, r => local(r.request().url()) ? r.continue() : r.abort());
    await page.goto(host(w, false));
    const fr = page.frameLocator("#gk"), frame = page.frame({ url: /index\.html/ });
    await fr.locator("#stap-0").waitFor();
    ok(await fr.locator("#stap-0").isVisible(), w + ": tool laadt in iframe (voorblad)");
    const dims = () => frame.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, sh: document.documentElement.scrollHeight, ch: document.documentElement.clientHeight }));
    ok(await frame.evaluate(() => document.documentElement.classList.contains("is-ingebed")), w + ": klasse is-ingebed staat op html in het iframe");
    // Na een stapwissel volgt de iframe de hoogte van de inhoud: geen verticale scrollbalk in het iframe, en de hoogte past (ook kleiner dan het vorige: niets plakt).
    const rust = async () => {
      await page.waitForFunction(() => window.__hoogte && Math.abs(document.getElementById("gk").offsetHeight - window.__hoogte) <= 1);
      await page.waitForTimeout(120);
      await page.waitForFunction(() => Math.abs(document.getElementById("gk").offsetHeight - window.__hoogte) <= 1);
    };
    let vorigeBoven = 0;
    const hoogtes = {};
    for (const tab of [0, 1, 2, 3, 4, 5, 6, 7]) {
      await gaNaarStap(fr, tab);
      await rust();
      const d = await dims();
      ok(d.sw <= d.cw + 1, `${w}: stap ${tab} geen horizontale scroll in het iframe (${d.sw} > ${d.cw})`);
      ok(d.sh <= d.ch + 1, `${w}: stap ${tab} geen verticale scrollbalk in het iframe (${d.sh} > ${d.ch})`);
      hoogtes[tab] = d.ch;
      const boven = await page.evaluate(() => window.__boven);
      ok(boven > vorigeBoven, `${w}: stap ${tab}: bericht boven na de stapwissel`);
      vorigeBoven = boven;
    }
    ok(new Set(Object.values(hoogtes)).size > 1, w + ": de iframe-hoogte verschilt per stap (volgt de inhoud)");
    const msgs = await page.evaluate(() => window.__msgs);
    ok(msgs.length > 0 && msgs.every(m => m.bron === "gitekompas" && ((m.type === "hoogte" && Object.keys(m).sort().join() === "bron,hoogte,type" && Number.isInteger(m.hoogte)) || (m.type === "boven" && Object.keys(m).join() === "bron,type"))), w + ": alle berichten hebben alleen bron, type (en hoogte)");
    // Een keuzehulp openen en sluiten verandert de hoogte en de iframe volgt, zonder scrollbalk.
    await gaNaarStap(fr, 1); await rust();
    const sum = fr.locator("details.help > summary, details[data-hulp] > summary").first();
    if (await sum.count()) {
      const h0 = await page.evaluate(() => document.getElementById("gk").offsetHeight);
      await sum.click(); await page.waitForTimeout(150); await rust();
      const dOpen = await dims();
      ok(dOpen.sh <= dOpen.ch + 1, w + ": keuzehulp open: geen verticale scrollbalk");
      ok(await page.evaluate(() => document.getElementById("gk").offsetHeight) > h0, w + ": keuzehulp open: iframe groeit mee");
      await sum.click(); await page.waitForTimeout(150); await rust();
      const dDicht = await dims();
      ok(dDicht.sh <= dDicht.ch + 1 && dDicht.ch <= h0 + 2, w + ": keuzehulp dicht: iframe krimpt weer");
    }
    // Vaste elementen: niets fixed in ingebedde modus; sticky alleen waar het binnen het iframe past.
    const pos = await frame.evaluate(() => [...document.querySelectorAll("*")].filter(e => /^(sticky|fixed)$/.test(getComputedStyle(e).position)).map(e => ({ p: getComputedStyle(e).position, id: e.id, vis: getComputedStyle(e).display !== "none" })));
    ok(pos.every(p => p.p !== "fixed" || !p.vis), w + ": geen zichtbaar fixed element in ingebedde modus: " + JSON.stringify(pos));
    if (w < 700) {
      // Mobiel: balk in de stroom boven de stapinhoud; paneel opent in de documentstroom direct onder de balk; Escape sluit en geeft de focus terug.
      await gaNaarStap(fr, 2); await rust();
      const barPos = await frame.evaluate(() => getComputedStyle(document.getElementById("bar")).position);
      ok(barPos === "static" || barPos === "sticky", w + ": balk is static of sticky (" + barPos + ")");
      await fr.locator("#barBtn").click(); await rust();
      const geo = await frame.evaluate(() => { const b = document.getElementById("bar").getBoundingClientRect(), n = document.getElementById("nav"), r = n.getBoundingClientRect(), main = document.getElementById("main").getBoundingClientRect(); return { barVis: b.height > 0, navVis: r.height > 0, navPos: getComputedStyle(n).position, navTop: Math.round(r.top + scrollY), barBottom: Math.round(b.bottom + scrollY), mainTop: Math.round(main.top + scrollY), navBottom: Math.round(r.bottom + scrollY), sh: document.documentElement.scrollHeight, ch: document.documentElement.clientHeight, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }; });
      ok(geo.barVis && geo.navVis, w + ": balk en paneel zichtbaar");
      ok(geo.navPos === "static", w + ": paneel staat in de documentstroom, niet fixed (" + geo.navPos + ")");
      ok(Math.abs(geo.navTop - geo.barBottom) <= 4, `${w}: paneel direct onder de balk (${geo.navTop} vs ${geo.barBottom})`);
      ok(geo.mainTop >= geo.navBottom - 1, w + ": paneel staat boven de stapinhoud, niet erover");
      ok(geo.sh <= geo.ch + 1 && geo.sw <= geo.cw + 1, w + ": met open paneel geen scrollbalken in het iframe");
      await frame.evaluate(() => document.getElementById("barBtn").focus());
      await page.keyboard.press("Escape"); await rust();
      ok(!(await fr.locator("#nav").isVisible()) && (await fr.locator("#barBtn").getAttribute("aria-expanded")) === "false", w + ": Escape sluit het paneel");
      ok(await frame.evaluate(() => document.activeElement && document.activeElement.id === "barBtn"), w + ": focus terug op de knop Stappen");
      const dd = await dims();
      ok(dd.sh <= dd.ch + 1, w + ": na sluiten krimpt de iframe weer, geen scrollbalk");
    }
    // Taak 2A: onderaan stap 4 staan Vorige stap en Naar het stappenoverzicht; beide sturen een bericht boven en geven geen horizontale scroll.
    {
      await gaNaarStap(fr, 4); await rust();
      const b0 = await page.evaluate(() => window.__boven);
      const vorige = fr.locator('#stap-4 [data-stap-vorige="4"]'), overzicht = fr.locator("#stap-4 [data-stap-overzicht]");
      ok(await vorige.isVisible() && await overzicht.isVisible(), w + ": stap 4: Vorige stap en Naar het stappenoverzicht zichtbaar");
      for (const kn of [vorige, overzicht]) { const r = await kn.evaluate(e => e.getBoundingClientRect().height); ok(r >= 44, w + ": aanraakdoel minstens 44 px (" + r + ")"); }
      await overzicht.click(); await rust();
      ok(await page.evaluate(() => window.__boven) > b0, w + ": Naar het stappenoverzicht stuurt een bericht boven");
      ok(await frame.evaluate(() => document.activeElement && document.activeElement.getAttribute("data-stap") === "4" && !!document.activeElement.closest("#nav")), w + ": focus op de knop van de huidige stap in het overzicht");
      if (w < 700) ok(await fr.locator("#nav").isVisible() && (await fr.locator("#barBtn").getAttribute("aria-expanded")) === "true", w + ": op mobiel opent het stappenpaneel");
      const dO = await dims(); ok(dO.sw <= dO.cw + 1, w + ": geen horizontale scroll na Naar het stappenoverzicht");
      const b1 = await page.evaluate(() => window.__boven);
      await vorige.click(); await rust();
      ok(await fr.locator("#stap-3").isVisible() && !(await fr.locator("#stap-4").isVisible()), w + ": Vorige stap gaat naar stap 3");
      ok(await page.evaluate(() => window.__boven) > b1, w + ": Vorige stap stuurt een bericht boven");
      ok(await frame.evaluate(() => document.activeElement && document.activeElement.id === "stap-3-kop"), w + ": focus op de kop van stap 3");
      const dV = await dims(); ok(dV.sw <= dV.cw + 1, w + ": geen horizontale scroll na Vorige stap");
    }
    // Stap 7: de link naar de volledige pagina is zichtbaar in het iframe.
    await gaNaarStap(fr, 7); await rust();
    const lnk = fr.locator('a[href="https://gitekompas-fr.vercel.app/#stap-7"]');
    ok(await lnk.isVisible() && (await lnk.getAttribute("target")) === "_blank" && /noopener/.test(await lnk.getAttribute("rel")), w + ": link Open op volledige pagina zichtbaar met target=_blank en rel=noopener");
    // De link is opgemaakt als secundaire knop: niet de standaard blauwe linkkleur, aanraakdoel van minstens 44 px.
    const lst = await lnk.evaluate(a => { const c = getComputedStyle(a), r = a.getBoundingClientRect(); return { kleur: c.color, h: r.height, rand: c.borderTopWidth }; });
    ok(lst.kleur !== "rgb(0, 0, 238)" && lst.kleur !== "rgb(0, 0, 255)", w + ": link Open op volledige pagina niet in standaard blauw (" + lst.kleur + ")");
    ok(lst.h >= 44, w + ": link Open op volledige pagina minstens 44 px hoog (" + lst.h + ")");
    // Een externe link opent veilig in een nieuw tabblad.
    const ext = await frame.evaluate(() => [...document.querySelectorAll('a[target="_blank"]')].every(a => /noopener/.test(a.rel)));
    ok(ext, w + ": alle links met target=_blank hebben rel=noopener in de DOM");
    // Alle externe links (http) in het voorblad en het dossier openen veilig: rel=noopener en nieuw tabblad.
    for (const tab of [0, 7]) {
      await gaNaarStap(fr, tab);
      const links = await frame.evaluate(() => [...document.querySelectorAll('a[href^="http"]')].map(a => ({ href: a.href, rel: a.rel, target: a.target })));
      ok(links.every(l => /noopener/.test(l.rel) && l.target === "_blank"), `${w}: stap ${tab}: alle externe links hebben target=_blank en rel=noopener: ` + links.filter(l => !/noopener/.test(l.rel)).map(l => l.href).join(", "));
    }
    // Navigatie werkt vanaf stap 0 en stap 7: de volgende of vorige stap komt in beeld en krijgt aria-current.
    await gaNaarStap(fr, 0);
    ok(await fr.locator("#stap-0").isVisible() && !(await fr.locator("#stap-7").isVisible()), w + ": navigatie naar stap 0 toont alleen het voorblad");
    await gaNaarStap(fr, 7);
    ok(await fr.locator("#stap-7").isVisible() && !(await fr.locator("#stap-0").isVisible()), w + ": navigatie naar stap 7 toont alleen het dossier");
    await gaNaarStap(fr, 3);
    ok(await fr.locator("#stap-3").isVisible() && (await fr.locator('#nav [data-stap="3"]').getAttribute("aria-current")) === "step", w + ": navigatie naar stap 3 vanaf stap 7 werkt en markeert de huidige stap");
    // Print: de navigatie, de balk en de zijbalk verdwijnen; alleen het dossier blijft.
    await gaNaarStap(fr, 7);
    await page.emulateMedia({ media: "print" });
    const pr = await frame.evaluate(() => { const vis = id => { const e = document.getElementById(id); return !!e && getComputedStyle(e).display !== "none"; }; return { nav: vis("nav"), bar: vis("bar"), skip: vis("skipLink"), dossier: vis("report"), stap0: vis("stap-0"), stap3: vis("stap-3"), sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }; });
    ok(!pr.nav && !pr.bar && !pr.skip, w + ": print-CSS verbergt navigatie, balk en skip-link");
    ok(pr.dossier && !pr.stap0 && !pr.stap3, w + ": print toont alleen het dossier");
    await page.emulateMedia({ media: "screen" });
    ok(errs.length === 0, w + ": geen scriptfouten: " + errs.join("; "));
    await ctx.close();

    // Buiten een iframe werkt de tool als voorheen: geen klasse is-ingebed, de link naar de volledige pagina is verborgen, de balk blijft sticky op mobiel.
    const c3 = await browser.newContext({ viewport: { width: w, height: 800 }, locale: "nl-NL" });
    const p3 = await c3.newPage(); p3.setDefaultTimeout(8000);
    await p3.route(/.*/, r => local(r.request().url()) ? r.continue() : r.abort());
    await p3.goto(toolUrl + "#stap-7");
    await p3.locator("#stap-7").waitFor();
    ok(!(await p3.evaluate(() => document.documentElement.classList.contains("is-ingebed"))), w + ": buiten een iframe geen klasse is-ingebed");
    ok(!(await p3.locator('a[href="https://gitekompas-fr.vercel.app/#stap-7"]').isVisible()), w + ": buiten een iframe is de link naar de volledige pagina verborgen");
    if (w < 700) ok(await p3.evaluate(() => getComputedStyle(document.getElementById("bar")).position) === "sticky", w + ": buiten een iframe blijft de balk sticky");
    await c3.close();

    // Third-party-achtig iframe: sandbox zonder allow-same-origin geeft een opaque origin; localStorage gooit een SecurityError.
    const c2 = await browser.newContext({ viewport: { width: w, height: 800 }, locale: "nl-NL" });
    const p2 = await c2.newPage(); p2.setDefaultTimeout(8000);
    const e2 = []; p2.on("pageerror", e => e2.push(String(e)));
    await p2.route(/.*/, r => local(r.request().url()) ? r.continue() : r.abort());
    await p2.goto(host(w, true));
    const f2 = p2.frameLocator("#gk");
    await f2.locator("#stap-0").waitFor();
    const fr2 = p2.frame({ url: /index\.html/ });
    ok(await fr2.evaluate(() => { try { localStorage.getItem("x"); return false; } catch (e) { return true; } }), w + ": localStorage is in dit iframe echt geblokkeerd");
    await gaNaarStap(f2, 6);
    ok(await f2.locator("#storeNotice").isVisible() && /Opslaan in deze browser is mislukt/.test(await f2.locator("#storeNotice").innerText()), w + ": melding dat opslaan niet lukt");
    ok(e2.length === 0, w + ": geen crash zonder localStorage: " + e2.join("; "));
    await c2.close();
  }
} finally {
  await browser.close();
  fs.rmSync(dir, { recursive: true, force: true });
  server.close();
}
console.log("GîteKompas iframe: " + n + " controles geslaagd.");
