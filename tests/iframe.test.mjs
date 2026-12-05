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
ok(!/window\.top|top\.location|parent\.location/.test(html), "geen frame-busting");
ok(!/postMessage/.test(html), "geen postMessage nodig: de pagina scrolt zelf binnen het iframe");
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
const host = (w, sandbox) => {
  const f = path.join(dir, "host-" + w + (sandbox ? "-sb" : "") + ".html");
  fs.writeFileSync(f, `<!doctype html><meta charset="utf-8"><body style="margin:0"><iframe id="gk" src="${toolUrl}" title="GîteKompas" style="border:0;width:${w}px;height:700px"${sandbox ? ' sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"' : ""}></iframe></body>`);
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
    for (const tab of [0, 1, 2, 3, 4, 5, 6, 7]) {
      await gaNaarStap(fr, tab);
      const d = await dims();
      ok(d.sw <= d.cw + 1, `${w}: stap ${tab} geen horizontale scroll in het iframe (${d.sw} > ${d.cw})`);
    }
    // Hoogte: de inhoud is hoger dan het iframe en scrolt binnen het iframe (niets afgekapt, geen vaste 100vh).
    const d = await dims();
    ok(d.sh > d.ch, w + ": inhoud hoger dan het iframe");
    await frame.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    ok(await frame.evaluate(() => window.scrollY > 0), w + ": het iframe scrolt tot onderaan");
    // Sticky/fixed elementen blijven binnen het iframe zichtbaar.
    const pos = await frame.evaluate(() => [...document.querySelectorAll("*")].filter(e => /^(sticky|fixed)$/.test(getComputedStyle(e).position)).map(e => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, h: innerHeight, vis: getComputedStyle(e).display !== "none" }; }));
    ok(pos.filter(p => p.vis).every(p => p.bottom > 0 && p.top < p.h), w + ": sticky/fixed elementen liggen in het zichtbare iframe");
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
