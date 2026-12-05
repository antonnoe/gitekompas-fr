# CLAUDE.md

Repo: gitekompas-fr

## Wat dit is
GîteKompas FR: een exploitatie-assistent voor wie in Frankrijk een gîte, chambre d'hôtes of andere toeristische verhuur exploiteert (belastingrekenregels, micro-BIC, minimumheffing niet-residenten, marketing). Één pagina met rekenlogica in de browser.

## Live adres
Niet in de repo vastgelegd.

## Opbouw
- index.html: de hele tool (opmaak en script)
- peil-config.js: vaste waarden en Peil-label (GK_CONFIG, PEIL_STAND)
- peil/waarden.json: kopie van de waarden uit Peil, het parameterregister van Communities Abroad
- tests/peil.test.mjs: vergelijkt peil-config.js met peil/waarden.json
- tests/rekenregels.test.mjs: rekentest van taxCompute() en marketingCompute()
- tests/v3.test.mjs: regressietests (startjaar, sociaal Onbekend, rapport zonder invoer, kwaadaardige localStorage, V1-migratie)
- tests/v4.test.mjs: regressietests (btw-keuze en btw-regel, barèmejaar en beperkingen, woonstaatregel, ZFRR-melding, compliance per activiteit, ARIA, privacytekst)
- tests/v5.test.mjs: regressietests (startjaar-proratie, kosten en leninglast naar rato, rapportbanner, btw bij chambres d'hôtes, compliance met bron en datum)
- tests/v6.test.mjs: regressietests (startjaarsuggestie met geïnjecteerde klok, compliance met bron en datum, dashboardlabels in het startjaar)
- tests/v7.test.mjs: regressietests (exploitatiePeriode, blokkade bij tegenstrijdig startjaar, prognose versus fiscaal parameterjaar, btw incl., fiscalGate per voorwaarde, micro-toegang)
- tests/v8.test.mjs: regressietests (keuzehulppatroon HULP/STATUS/runAs, schema 3 en migratie, soort en classificatie met afgeleide activiteit, keuzehulp A en B, load()-whitelist)
- tests/v9.test.mjs: regressietests (keuzehulp C fiscale residentie, D sociaal stelsel en D2 sociaal regime, residentie Niet vastgesteld met poortreden, doorgifte alleen op klik, EU-regels alleen als tekst met label nog te verifiëren)
- tests/v10.test.mjs: regressietests (keuzehulp E LMNP/LMP via lmpAfleiding, regimevergelijking micro-BIC versus réel met keuzehulp F, neutrale adviseRegime-tekst, kostenchecklist met status en basis per eenheid)
- tests/v8.test.mjs: keuzehulp A en B, schema 3 met migratie, soort en classificatie
- tests/v9.test.mjs: keuzehulp C en D, residentie Niet vastgesteld, sociaal regime
- tests/v10.test.mjs: keuzehulp E en F, regimevergelijking, kostenchecklist
- tests/v11.test.mjs: controlelijsten ZFRR en btw, bron van prijs en bezetting, afschrijving en financiering
- tests/v12.test.mjs: route per gebruiker, begeleiding uit, Open beslissingen en Beslissingen en status uit één gedeelde functie (30 profielen)
- tests/v14.test.mjs: noodverband na de gebruikersreisaudit (hulpen standaard dicht en één tegelijk open, geen zijstap en geen startantwoord meer sinds pakket 3, zichtbare melding bij teruggevallen waarden, startjaarknop, open beslissingen in tabvolgorde)
- tests/v15.test.mjs: regressietests pakket 3 (vervallen hulpvragen, Gebruik dit zet veld en status, btw-poort via status Nog onbekend, begeleiding uit, migratie van eerdere hulpantwoorden naar een notitie bij het veld)
- tests/browser.test.mjs: echte-browsertest met Playwright (Chromium); draait in CI na `npm install --no-save playwright@1.63.0` (vastgezet op de lokale versie) en `npx playwright install --with-deps chromium`
- tests/v13.test.mjs: btw-grenzen uit één bron (HULP_DREMPELS, elk getal één keer in index.html), uitleg prélèvements sociaux (PS_UITLEG)
- tests/v15.test.mjs: één invoerplek per keuzehulp (Gebruik dit, btw-poort via status, begeleiding uit, migratie van eerdere antwoorden naar een notitie)
- tests/v16.test.mjs: controlelijsten als invoer (één opslagplaats state.hulp.antw, afleiding ZFRR voor alle combinaties, nooit gunstig bij Weet ik niet, migratie met melding, Wis alleen met antwoorden, links met rel=noopener)
- tests/v17.test.mjs: het dossier (stap 7): dossierHtml en dossierTekst uit één dossierModel op 30 profielen, geen bedrag bij gesloten poort, XSS en markdown-escape, lege state, Kopieer met en zonder klembord, print-CSS
- tests/iframe.test.mjs: Playwright, de tool als iframe van 390 en 1280 px (geen horizontale scroll, sticky, localStorage geblokkeerd in sandbox-iframe, rel=noopener)
- fonts/: Poppins en Mulish als woff2 (latin en latin-ext) met OFL-licentieteksten; zelf gehost
- .github/workflows/peil-controle.yml: draait de Node-tests bij elke push, wekelijks (maandag) en handmatig
- LICENSE

## Techniek
Statisch, zonder framework, zonder package.json en zonder bouwstap. Tests zijn Node-scripts zonder afhankelijkheden (Node 22 in de workflow). Alleen tests/browser.test.mjs heeft het pakket playwright en een Chromium nodig; de workflow installeert die per run (geen package.json) en lokaal draai je `node tests/browser.test.mjs` (de pagina wordt als bestand geladen, externe verzoeken worden geblokkeerd). Proratie in het startjaar hangt alleen aan het veld startjaar (Tab 4) en de startmaand (Tab 1), niet aan MICRO_JAAR. Opgeslagen toestand heeft schemaversie 3 (sleutel gitekompas_v1; migratie van 1 en 2 in load()); load() accepteert alleen bekende sleutels en waarden. Toestand staat in localStorage (sleutel gitekompas_v1).

## Dossier (stap 7)
Het oude rapport bestaat niet meer. `dossierModel()` verzamelt alles uit bestaande functies (besluitRegels, stapSamenData, cashflowData, regimeRijen, complianceModel, taxCompute, marketingCompute) en rekent niets zelf; `dossierHtml(m)` (scherm en print, in `#report`) en `dossierTekst(m)` (markdown, knop Kopieer als tekst met terugval op een tekstvak) zijn pure weergaven van dat ene model. Blokken: groep, p, melding, lijst, kv, tabel, kop, besluiten, waar, links, slot. Secties hebben ids (reportKV, reportKPIs, reportFin, reportTax, reportMkt, reportCashflow, reportBesluit, reportAssumptions, reportComp, dossierStapN, ...) met een sluitmarkering `<!--/id-->`; Node-tests lezen een sectie met de helper `sec(html,id)`. Bij een gesloten fiscale poort toont het dossier ook in de regimevergelijking geen bedragen. De slotregel (DOSSIER_SLOT_HTML) staat als één stuk in de bron omdat tests/peil.test.mjs de plek van `reportPeil` direct na de disclaimer in index.html controleert.

## Keuzehulp-patroon (HULP)
Alle begeleiding is data in `const HULP` in index.html (vragen, voorwaarden, uitkomsten, bronnen met datum); één renderer en één delegated handler bouwen er `<details>` met fieldsets van. Sinds pakket 3 is er één invoerplek per beslissing: het veld in de stap zelf. De hulp (A, B, C, D, D2, E, F, prijs, bezetting, btw) is een inklapbare uitleg direct onder dat veld, zonder zijstap, zonder "Terug naar" en zonder tweede invoer; hulpvragen die letterlijk hetzelfde vragen als het veld bestaan niet meer. "Dat weet ik nog niet" is een keuze in het veld zelf en geeft de status Nog onbekend (btwBasis kent die keuze; de btw-poort `hulpPoortDicht("btw")` steunt op die status). Antwoorden van een keuzehulp bij één veld staan alleen in het geheugen (`hulpWerk`) en worden niet opgeslagen; alleen de controlelijsten (HULP_LIJSTEN: zfrr, btw q2 en q3, afschr) bewaren antwoorden in `state.hulp.antw` (pakket 4 pakt die aan). Een antwoord schrijft nooit stil naar de rekenmotor: alleen de knop "Gebruik dit" doet dat (`hulpKies`, via applyInput, met status Door gebruiker bevestigd of Aanname bij een onzeker antwoord), daarna klapt de uitleg dicht, krijgt het veld focus en meldt een verborgen aria-live vlak wat er is ingevuld. Wat al in het veld staat verschijnt als uitleg (`HULP.<id>.stand`), niet als antwoord. Elke beslissing krijgt een van zes statuslabels (STATUS: Feitelijk vastgesteld, Door gebruiker bevestigd, Aanname, Voorgenomen, Nog onbekend, Niet van toepassing); `besluitRegels()` (met HULP_BESLUIT) is de enige bron voor het dashboard (Open beslissingen), "Dit hebben we gedaan" en het rapportblok (Beslissingen en status), en een ingevulde waarde zonder status telt als Aanname. Alle hulpen staan standaard dicht en er is er hooguit één tegelijk open (open-stand komt uit de DOM; `hulpOpenen()` zet toestand en DOM samen); HULP_ROUTE.regel bepaalt per gebruikersroute bij welke hulpen een open beslissing een compacte regel met de knop "Help mij kiezen" krijgt. Migratie binnen schema 4: een eerder opgeslagen hulpantwoord (laadHulp geeft het door aan `migreerHulpAntwoorden`) dat afweek van het veld wordt een korte notitie `state.hulp.eerder[pad]` bij het veld ("Eerdere keuzehulp: ..., niet overgenomen. Je veld is niet gewijzigd"), zichtbaar bij de hulp en in de beslissingsrijen, en weg zodra het veld zelf wijzigt; btw.q1 Weet ik niet werd de status Nog onbekend van btwBasis. Waarden die door een wijziging elders terugvallen (socialMode, zfrrVoorwaarden) krijgen een zichtbare melding (resetMeldingen) met reden en knop naar de hulp. Controlelijsten (HULP_LIJSTEN: zfrr, btw, afschr) zijn zelf de invoer: hun antwoorden staan in state.hulp.antw (de enige opslagplaats, schema blijft 4) en hebben geen Gebruik dit of Neem over. Bij ZFRR leidt `zfrrAfleiden()` direct tax.zfrrVoorwaarden en tax.zfrrDiensten af (één Nee geeft no, alle zeven Ja yes, al het andere unknown met Nog onbekend; zfrrOk, de zonebevestiging, wordt nooit afgeleid); de twee velden staan verborgen en uitgeschakeld in de pagina. Een wijziging elders wist alleen de betrokken antwoorden (ZFRR_RESET_VRAGEN); na het laden blijft een afwijkend opgeslagen veld staan, met melding en knop "Gebruik de controlelijst". Alleen de ZFRR-lijst (`invoer:true`) blijft bij "Begeleiding uit" staan. Externe leeslinks (LINK_ZFRR_AANWERVING, VERDER_LEZEN = [{titel,url}] voor stap 2 en het dossier) gaan altijd met rel=noopener en target=_blank. `hulp.modus="uit"` (schakelaar in het dashboard) verbergt alleen de uitleg, nooit het veld, en wist niets; een keuzehulp is nooit verplicht.

## Peil-verzoeken
Waarden die alleen als tekst in de keuzehulp staan (HULP_DREMPELS, nooit in een berekening) en die de Peil-agent moet opnemen:
- cdhMaxKamers en cdhMaxPersonen: p.fr.cdh.max_kamers_personen (Code du tourisme D324-13)
- classementJaren: p.fr.classement.geldigheid (D324-4)
- vrijstellingKamer: p.fr.ir.vrijstelling_kamer_passanten (art. 35 bis CGI)
- zfrrWerknemers: p.fr.gite.zfrr_voorwaarden
- btwParaNachten, btwParaDiensten en btwParaDienstenTotaal: p.fr.tva.parahotel_criteria
- btwFranchiseLogies en btwFranchiseLogiesLopend: p.fr.tva.franchise_logies
- btwTarief: p.fr.tva.taux_logies
- BTW_REGEL (dienstenfranchise 37.500 en 41.250) staat als tekst in index.html en is met een eigen audit geverifieerd; ook opnemen in Peil.
Zodra een waarde in peil-config.js staat, de entry in HULP_DREMPELS vervangen door een {{g.PAD}}-token.

## Externe diensten en namen van omgevingsvariabelen
- Adreszoeker data.geopf.fr (geocodage) en het DILA-annuaire (api-lannuaire.service-public.gouv.fr) voor de mairie-opzoeking
- Lettertypen zelf gehost (fonts/), geen Google Fonts
- Geen omgevingsvariabelen, geen sleutels

## Hoe het live gaat
Niet in de repo vastgelegd (geen vercel.json, CNAME of README). De pagina is statisch.

## Regels en besluiten
- peil-config.js (commentaar): de waarden komen uit Peil en peil/waarden.json is de kopie; bij elke controle alleen PEIL_STAND aanpassen (en peil/waarden.json); tests/peil.test.mjs bewaakt dat het bestand overeenkomt.
- tests/peil.test.mjs (commentaar): peil/waarden.json wordt door de Peil-agent bijgewerkt; na een update laat de test zien welke constante in peil-config.js mee moet.

Laatst nagelopen: 5 november 2026
