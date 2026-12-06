# CLAUDE.md

Repo: gitekompas-fr

## Wat dit is
GîteKompas FR: een exploitatie-assistent voor wie in Frankrijk een gîte, chambre d'hôtes of andere toeristische verhuur exploiteert (belastingrekenregels, micro-BIC, minimumheffing niet-residenten, marketing). Één pagina met rekenlogica in de browser, opgebouwd als zeven stappen plus een voorblad: van situatie tot dossier.

## Live adres
Het permanente productieadres is https://gitekompas-fr.vercel.app/ (productie = branch main). Rollbackpunt: de vorige productie-deployment dpl_6bKp9RWcwo1vs9Sx6HrbjLnnoVt2 (commit 227424c, de tabversie); live sinds 5 december 2026 is commit 3b9a3f0 (stappenmodel). Geen vercel.json, CNAME of README in de repo; de pagina is statisch.

## Opbouw
- index.html: de hele tool (opmaak en script)
- peil-config.js: vaste waarden en Peil-label (GK_CONFIG, PEIL_STAND 2026-12-06)
- peil/waarden.json: kopie van de waarden uit Peil, het parameterregister van Communities Abroad
- fonts/: Poppins en Mulish als woff2 (latin en latin-ext) met OFL-licentieteksten; zelf gehost
- .github/workflows/peil-controle.yml: draait alle tests bij elke push, wekelijks (maandag) en handmatig
- LICENSE
- tests/ (Node-scripts zonder afhankelijkheden, tenzij anders vermeld):
  - peil.test.mjs: vergelijkt peil-config.js met peil/waarden.json
  - rekenregels.test.mjs: rekentest van taxCompute() en marketingCompute()
  - ui.test.mjs en v2.test.mjs: dashboard, init en eerste regressies
  - v3: startjaar, sociaal Onbekend, rapport zonder invoer, kwaadaardige localStorage, V1-migratie
  - v4: btw-keuze en btw-regel, barèmejaar, woonstaatregel, ZFRR-melding, compliance per activiteit, ARIA, privacytekst
  - v5: startjaar-proratie, kosten en leninglast naar rato, btw bij chambres d'hôtes, compliance met bron en datum
  - v6: startjaarsuggestie met geïnjecteerde klok, dashboardlabels in het startjaar
  - v7: exploitatiePeriode, blokkade bij tegenstrijdig startjaar, prognose versus fiscaal parameterjaar, fiscalGate per voorwaarde, micro-toegang
  - v8: keuzehulppatroon HULP/STATUS/runAs, soort en classificatie, keuzehulp A en B, load()-whitelist
  - v9: keuzehulp C (fiscale residentie), D en D2 (sociaal stelsel en regime), residentie Niet vastgesteld, EU-regels alleen als tekst
  - v10: keuzehulp E (LMNP/LMP) en F, regimevergelijking, neutrale adviseRegime-tekst, kostenchecklist
  - v11: controlelijsten ZFRR en btw, bron van prijs en bezetting, afschrijving en financiering
  - v12: route per gebruiker, begeleiding uit, Open beslissingen en Beslissingen en status uit één gedeelde functie (30 profielen)
  - v13: btw-grenzen uit één bron (HULP_DREMPELS), uitleg prélèvements sociaux (PS_UITLEG)
  - v14: hulpen standaard dicht en één tegelijk open, startantwoord uit het ingevulde veld, melding bij teruggevallen waarden, startjaarknop
  - v15: één invoerplek per keuzehulp, Gebruik dit, btw-poort via status Nog onbekend, migratie van eerdere hulpantwoorden
  - v16: controlelijsten als invoer, afleiding ZFRR, Weet ik niet is Nog onbekend, links met rel=noopener
  - v17: dossier (dossierHtml en dossierTekst als pure weergaven van één dossierModel)
  - v18: herstelronde na keuring (stap 7 en dashboard volgen open punten en fiscale poort, mobiele tabelbijschriften, versielabel, teruggezet-melding btwBasis)
  - v19: ingebed op Infofrankrijk (detectie, berichten met alleen bron, type en hoogte, niets buiten een iframe, debounce, boven na stapwissel, link naar volledige pagina)
  - v20: indicatief rekenen bij een prognosejaar na het parameterjaar (start 2027: bedragen met label, status Aanname, open punt gelijk geteld op dashboard, Open beslissingen en dossier; andere poortredenen blokkeren; geïnjecteerde parameterset 2027 haalt het label weg) en de knoppen Vorige stap en Naar het stappenoverzicht (Playwright, 390 en 1280 px)
  - v21: herstelronde na keuring (indicatief-label één keer per plek met de jaren uit peil-config.js, wereldinkomen, poortmelding met veldnaam en knop, activiteitlabel, startjaar en micro-waarschuwing, huurwaarde Aanname, telling en volgorde open punten, dossierstap ingevuld maar niet bevestigd, CFE in het oprichtingsjaar)
  - v22: waarheidsgetrouwe statussen (herkomst per veld: standaard blijft Aanname na bevestigen, zelf ingevuld wordt bevestigd, leeg blijft Nog onbekend; lege kostenpost nooit stil nul en waarschuwing blijft; start Voorgenomen; migratie van opslag zonder herkomst; voortgang nooit 100/100 met open punten)
  - v22: waarheidsgetrouwe statussen (herkomst per veld, standaardwaarden blijven Aanname, lege kostenpost nooit stil nul, afgeleide waarden nooit Feitelijk vastgesteld), Zelf ingevuld N van M velden in plaats van een score, één bron voor bevestigd (stapBevestigStatus), herkomst voor alle invoervelden (generieke test over alle input, select en textarea), stap 4 per post met eigen status, voorbeeldomzet zichtbaar in stap 6
  - stappen.test.mjs: bedragen byte-identiek aan de momentopname tests/fixtures/bedragen-38ea2a0.json (nooit herschrijven); enige toegestane afwijking: profielen waarvan alleen de poortreden jaar is vervallen (indicatief, bedragen gelijk); sinds v22 draait de vergelijking met OUD_GEDRAG (lege kostenpost met status ingevuld zonder bedrag geldt als eigen keuze Werkelijk nul, dagen als bevestigd) byte-identiek aan de momentopname, en de nieuwe betekenis heeft identieke tax, social, marketing, cashflow, revenue en gate (alleen regimevergelijking-tekst en besluitregels verschillen)
  - stapkaders.test.mjs: stapkaders, stapbevestiging, terugzetten met melding, schema 4 en migratie
  - browser.test.mjs: echte browser (Playwright, Chromium)
  - iframe.test.mjs: Playwright, de tool als iframe van 390 en 1280 px (stap 0 t/m 7, ouderpagina die naar postMessage luistert en de iframe-hoogte zet: geen verticale of horizontale scrollbalk in het iframe, balk en paneel op mobiel in de stroom, navigatie, print-CSS, localStorage geblokkeerd in sandbox-iframe, alle externe links rel=noopener; onderaan stap 4 Vorige stap en Naar het stappenoverzicht sturen een bericht boven zonder horizontale scroll)

## Techniek
Statisch, zonder framework, zonder package.json en zonder bouwstap. Node 22 in de workflow. Alleen browser.test.mjs en iframe.test.mjs hebben het pakket playwright en een Chromium nodig; de workflow installeert die per run (`npm install --no-save playwright@1.63.0`, `npx playwright install --with-deps chromium`) en lokaal draai je `node tests/browser.test.mjs`. Voor een axe-controle: `npm i --no-save axe-core playwright` buiten de repo of zonder package.json aan te maken.
- Proratie in het startjaar hangt alleen aan het veld startjaar (stap 2) en de startmaand, niet aan MICRO_JAAR.
- De rekenmotor (taxCompute, socialCompute, realCompute, marketingCompute, revenueCompute, cashflowCompute, fiscalGate, exploitatiePeriode, microAccess, lmpAfleiding, regimeVergelijking) is onaangeroerd door de stappenomzetting; de nep-DOM in de tests gooit een fout bij een ontbrekend id, dus nieuwe code gebruikt alleen bestaande ids en de bewaakte helper voor window, hash en klembord.
- De testhaak `load();\n  setTab("t1");\n  renderAll();` moet letterlijk in index.html blijven staan.
- Opslag: localStorage, sleutel gitekompas_v1, schemaversie 4 (met optionele sleutel `herkomst`, zie Keuzehulp-patroon; een opslag zonder herkomst blijft geldig). load() accepteert alleen bekende sleutels en waarden. Migratie van schema 1, 2 en 3 in load() (migreerNaarV4): eenmalig een kopie van de ruwe oude tekst onder gitekompas_v1_schema3, eerdere keuzehulpantwoorden die van het veld afwijken worden een korte notitie bij het veld (het veld verandert niet), en nooit wordt bij het laden een waarde stil herschreven.

## Stappenmodel en navigatie
`const STAPPEN` is de ene bron: stap 0 Voorblad en stap 1 Situatie, 2 Exploitatie, 3 Project, 4 Kosten en financiering, 5 Omzet, 6 Belasting, 7 Dossier. Elke stap 1 tot en met 6 heeft vier vaste delen: Dit gaan we doen, vragen a, b, c, Dit hebben we gedaan en Klopt dit?. Navigatie, voorblad, kaders, Open beslissingen en dossier lezen STAPPEN; VELD_STAP koppelt elk veld aan een stap.
- Navigatie: zijbalk `<nav aria-label="Stappen">` met 8 knoppen vanaf 700 px; op mobiel een vaste balk met de knop Stappen die een vast, scrollend paneel opent (Escape sluit en geeft de focus terug). Status per stap uit stapStatus(n): huidig, bevestigd, open beslissing, nog niet begonnen; tekstlabel naast het icoon.
- Onderaan elke stap: "Vorige stap" (stap 1 tot en met 7; gebruikt toonStap, dus focus op de h1, aria-current, title, live-regio en ingebed het bericht boven; verandert niets aan invoer of bevestigingen) en "Naar het stappenoverzicht" (stap 0 tot en met 7; onder 700 px opent het stappenpaneel, daarna focus op de knop van de huidige stap in de navigatie; ingebed volgt een bericht boven). Zonder id, via data-stap-vorige en data-stap-overzicht en de gedelegeerde klikhandler; secundaire knopstijl, 44 px, niet in print; geen extra knoppen.
- Vrij springen: elke stap is altijd bereikbaar. Hash-routing #stap-0 t/m #stap-7; een hash met een veld-id opent de stap van dat veld en zet de focus erop. setTab(tN) is een alias voor de testhaak (TAB_NAAR_STAP).
- Focus en schermlezer: na een stapwissel de h1 van de stap, aria-current="step", document.title "Stap n van 7: <naam>, GîteKompas" en een verborgen live-regio (stapAankondiging). Skip-link "Naar de inhoud".
- Stapbevestiging: state.stappen.bevestigd voor stap 1, 2 en 6; stap 3, 4 en 5 gebruiken project.confirmed, financials.confirmed en marketing.confirmed via applyInput. Wijzigt een veld na bevestiging, dan vervalt de bevestiging met één melding (stapMelding). Soft gates: Ja, volgende stap kan altijd.
- Toegankelijkheid: zichtbare focus (blauw, 3 px), aanraakdoelen van 44 px, prefers-reduced-motion, axe-core zonder overtredingen op elke stap op 1280 en 390 px (behalve het Peil-label, zie peil-config.js).

## Keuzehulp-patroon (HULP)
Alle begeleiding is data in `const HULP` in index.html (vragen, voorwaarden, uitkomsten, bronnen met datum); één renderer en één delegated handler bouwen er `<details>` met fieldsets van.
- Eén invoerplek per beslissing: het veld zelf. Een keuzehulp bij een veld (A, B, C, D, D2, E, F) is een inklapbare uitleg met Help mij kiezen; de antwoorden zijn werkgeheugen (hulpWerk). Alleen de knop "Gebruik dit" (hulpKies) schrijft naar de rekenmotor, via applyInput, met de status uit de uitkomst. Vragen die 1-op-1 een veld zijn staan niet meer in de hulp.
- Controlelijsten (ZFRR, btw q2 en q3, afschrijving) zijn zelf de invoer, opgeslagen in state.hulp.antw. Bij ZFRR volgen zfrrVoorwaarden en zfrrDiensten direct uit de antwoorden; de zonebevestiging zfrrOk wordt nooit afgeleid. Weet ik niet is Nog onbekend en nooit gunstig.
- Elke beslissing krijgt een van zes statuslabels (STATUS: Feitelijk vastgesteld, Door gebruiker bevestigd, Aanname, Voorgenomen, Nog onbekend, Niet van toepassing); `besluitRegels()` (met HULP_BESLUIT) is de enige bron voor het dashboard (Open beslissingen), de stapsamenvattingen en het dossier; een ingevulde waarde zonder status telt als Aanname.
- Waarheidsgetrouwe statussen (v22): `state.herkomst` (pad naar true) houdt per veld bij of de gebruiker het zelf invulde of wijzigde (`zetZelf` in bind(), de opexkeuze Werkelijk nul of Niet van toepassing, de startjaarknop, Gebruik dit en de btw-keuze; ook invoer gelijk aan de standaardwaarde telt). Bevestigen van een stap verandert de herkomst nooit: alleen zelf ingevulde velden worden Door gebruiker bevestigd (`veldenStatus`), standaardwaarden blijven Aanname, lege velden Nog onbekend. Afgeleide waarden (startbegroting, jaarlijkse kosten, omzet, exploitatiedagen) krijgen nooit een gebruikersstatus (`afgeleidStatus`: Feitelijk vastgesteld als alle invoer zelf is ingevuld, anders Aanname; exploitatiedagen uit een voorgenomen start is Aanname). Een startmaand na de huidige maand is Voorgenomen (`startStatus`). Een lege kostenpost is altijd Dat weet ik nog niet (`opexStatusVan`, nooit stil Werkelijk nul, ook na bevestigen); het bedrag in de berekening blijft € 0 en de waarschuwing Onvolledig (ondergrens) staat in stap 4, stap 6, dashboard en dossier. Een opslag zonder herkomst geeft geen herkomst (Aanname); `laadHerkomst` neemt alleen bekende veldpaden met true over en herschrijft nooit een waarde. `voortgang()` (Invoervoortgang) is nooit 100 zolang `dossierPunten` iets bevat.
- Alle hulpen staan standaard dicht, hooguit één tegelijk open (hulpOpenen zet toestand en DOM samen). HULP_ROUTE.regel bepaalt per gebruikersroute bij welke hulpen een open beslissing een compacte regel met "Help mij kiezen" krijgt. Waarden die door een wijziging elders terugvallen (socialMode, zfrrVoorwaarden) krijgen een zichtbare melding (resetMeldingen) met reden en knop naar de hulp.
- `hulp.modus="uit"` (schakelaar op het voorblad) verbergt alle uitleg zonder iets te wissen; een keuzehulp is nooit verplicht.

## Dossier (stap 7)
dossierModel() bouwt één model uit dezelfde functies als het scherm; dossierHtml(m) en dossierTekst(m) zijn pure weergaven daarvan (dossierTekst geeft markdown voor Kopieer als tekst, via navigator.clipboard met terugval en een role=status-melding). Het dossier bevat samenvatting per stap, beslissingen en status met legenda, aannames en onzekerheden, cijfers, compliance en tijdlijn, bronnen met datum en disclaimer. Bij een dichte fiscale poort staat overal Niet vastgesteld. Print/PDF: @media print toont alleen het dossier (navigatie, balk, skip-link, stappen 0 t/m 6 en knoppen verborgen). Geen koppeling met DossierFrankrijk.

## Ingebed op Infofrankrijk
GîteKompas staat als iframe in een bericht op https://infofrankrijk.com/ (slug /gitekompas/). Buiten een iframe werkt de tool exact als voorheen.
- Detectie: één keer bij het laden (`INGEBED`: window.self !== window.top, een fout geldt als ingebed). Dan staat de klasse `is-ingebed` op het html-element.
- Berichten naar de ouder (alleen in ingebedde modus, `parent.postMessage(m,"*")`, nooit gebruikersinvoer of andere velden): `{bron:"gitekompas",type:"hoogte",hoogte:<geheel getal px>}` en `{bron:"gitekompas",type:"boven"}`. Hoogte = inhoudshoogte van de body (niet documentElement.scrollHeight, want die blijft nooit kleiner dan het iframe en laat een eerder gezette hoogte plakken); verstuurd bij laden, via ResizeObserver op documentElement, na elke stapwissel, na openen of sluiten van een keuzehulp en van het stappenpaneel; requestAnimationFrame-debounce en alleen als de hoogte meer dan 2 px veranderd is. `boven` volgt op elke stapwissel (niet bij het starten); focus en schermlezer-aankondiging blijven gelijk.
- Ouderpagina: accepteert alleen berichten van origin https://gitekompas-fr.vercel.app (en bij voorkeur e.source === iframe.contentWindow) met bron "gitekompas"; zet de iframe-hoogte uit `hoogte` en scrolt bij `boven` naar de bovenkant van de iframe. Geen vaste iframe-hoogte.
- Mobiel (onder 700 px) in ingebedde modus: de balk met de knop Stappen is static en staat in de stroom boven de stapinhoud; het stappenpaneel opent in de documentstroom direct onder de balk (niet fixed); Escape sluit het en geeft de focus terug. Er is in ingebedde modus geen zichtbaar fixed element en geen vh-eenheid (geen min-height:100vh-lus).
- Stap 7: alleen in ingebedde modus staat naast Print/PDF de link "Open op volledige pagina" (https://gitekompas-fr.vercel.app/#stap-7, target=_blank, rel=noopener) opgemaakt als secundaire knop (rand, maroon, 44 px, zichtbare focus) met een korte zin dat afdrukken daar soms beter werkt en de invoer er alleen zichtbaar is als de browser die deelt. Opslagmodel ongewijzigd.
- Testregel: tests/v19.test.mjs (detectie, berichtvorm, niets buiten een iframe, debounce) en tests/iframe.test.mjs (ouderpagina met luisteraar op 390 en 1280 px). Nieuwe code die iets naar de ouder stuurt, gaat uitsluitend via stuurBericht.

## Weergaveregels uit de herstelronde (v21)
- Indicatief-label: `indicatiefTekstVan` noemt de jaren uit GK.MICRO_JAAR (micro en sociale lasten: parameterjaar; barème inkomstenbelasting: parameterjaar min 1, zoals baremaJaarTekst). Het label staat één keer bovenaan de uitkomst van stap 6, één keer op het dashboard (dashNote) en één keer bovenaan de dossiersamenvatting (reportKPIs; scherm, print en tekst). Elders alleen de status Aanname (`indicatiefStatusHtml`), nooit de lange tekst.
- Poortreden `tab1` (profiel niet afgerond): de tekst van de reden blijft ongewijzigd (zit in de bedragen en hun vingerafdruk). `profielOntbreekt()` en `gateVeld()` noemen het ontbrekende veld en de stap; `gateStapVan()` plaatst de reden bij die stap (niet vast bij stap 1); `gateKnopHtml` geeft een knop via data-stap-terug naar het veld, ook in de poortmelding van het dossier (item met `knop`). De chips onder Waar sta je (in #report) zetten de focus op het veld zelf (`naarBeslissing(e,true)`); de chips op het dashboard houden de samenvatting van de keuzehulp. De micro-toegangsnotitie zegt "classificatie nog niet gekozen (stap 2)" in plaats van "Activiteit ontbreekt". `activiteitLabel()` zegt "classificatie nog niet gekozen" als het type wel is gekozen.
- Telling open punten: `puntenZin(punten)` is de enige zin ("3 open beslissingen, stap 6 nog niet bevestigd") voor dashboard en dossierkop (de invoervoortgang staat er alleen extra achter, "Invoervoortgang 70/100"); `besluitOpen` sorteert op stapnummer.
- `startjaarMicroWaarschuwing()` is alleen weergave (stap 6 en dossier): één blokje, voorwaardelijk geformuleerd ("Micro-BIC geldt in X en X+1. Ligt je omzet ook in X+1 boven de grens, dan geldt vanaf X+2 régime réel, tenzij een classement de grens verhoogt"), jaren vet, de omrekening alleen als "geschatte omzet op jaarbasis", bronregel (art. 50-0 CGI; BOI-BIC-DECLA-10-10-20 § 35 en § 50) apart eronder; `huurwaardeStd()` (huurwaarde niet zelf ingevuld, LMNP met eigen gebruik) geeft status Aanname; de CFE-melding (`CFE_STARTJAAR`) verandert de berekening niet.

## Statussen en voortgang (v22, tweede ronde)
- Invoermaat: geen score meer (voortgang() met plafond 99 is weg). `zelfIngevuld()` telt de velden met herkomst (state.herkomst) van alle velden in `herkomstPaden()` (VELD_PAD zonder adres en bevestigingsvlaggen); tekst "Zelf ingevuld: N van M velden" (`zelfIngevuldTekst`) in de zijbalk (#qualityLabel, uitleg als title), dashNote en dossier (kop en Aannames). `puntenZin` blijft de enige telling van open punten. `qualityScore()` blijft alleen voor de tests bestaan, nergens op het scherm.
- Bevestigd: `stapBevestigStatus(n)` (bevestigd, onvolledig, niet) is de enige bron voor dashboard, dossierkop, dossier en Klopt dit?; een bevestigde maar onvolledige stap heet overal "bevestigd, maar nog onvolledig", nooit tegelijk "nog niet bevestigd".
- Herkomst: één plek is bind() (elk invoerveld), plus de keuzehulp (hulpKies), btwBasis, startjaarknop en de kostenpoststatus (nul, nvt). Elk nieuw invoerveld moet via bind(); tests/v22.test.mjs loopt over alle input, select en textarea in index.html en laat falen als zelf invullen geen herkomst zet (vrijgesteld: adres, hulpModus, kopieerTekst, notities, opexSt en opexBs). Een opslag zonder veld herkomst (van vóór de registratie) krijgt herkomst voor elke waarde die van de standaardwaarde afwijkt (`leidHerkomstAf`); waarden gelijk aan de standaard blijven Aanname; een opslag met herkomst, ook een lege, wordt vertrouwd.
- Navigatie en stappenpaneel: stapStatus zegt bij een bevestigde stap altijd "bevestigd, ..." (bijvoorbeeld "bevestigd, 1 open beslissing" of "bevestigd, maar nog onvolledig"), gelijk aan dossier en datacontrole. De uitleg bij Zelf ingevuld staat als zichtbare regel (#zelfUitleg op het dashboard, #zelfUitlegNav in de zijbalk), niet alleen als title.
- Afgeleid: `afgeleidStatus` geeft altijd Aanname; een prognose (omzetscenario), som van kosten of afgeleide exploitatiedagen is nooit Feitelijk vastgesteld, alleen de locatie (opzoeking) is feit. Stap 4a toont elke ingevulde of niet-nul post met eigen status en de som als Aanname.
- Voorbeeldomzet: `voorbeeldOmzet()` (geen omzetbron low, mid, high, of manual met niet zelf ingevulde omzet) zet in stap 6 bij de rij Omzet "voorbeeldomzet (Aanname): kies je omzetbron in stap 5" met knop naar #omzetBron, en een toevoeging in de dossierkerncijfers. De berekening verandert niet.

## Peil-verzoeken
Peil-ronde 6 december 2026 (registerversie 1.18.27): alle 25 parameters waarin gitekompas-fr in `gebruikt_in` staat zijn opgenomen in peil/waarden.json; de waarden staan als constanten in peil-config.js (o.a. BTW, CDH, CLASSEMENT, KAMER_PASSANTEN, HOOFDVERBLIJF, REGISTRATIE, DPE, SEJOUR, CFE, TERUGNAME, GUICHET, MICRO_MIN_ABATT) en teksten gebruiken `{{g.PAD}}`-tokens. HULP_DREMPELS verwijst naar die constanten; in index.html staat geen los getal of losse datum meer voor een Peil-grootheid (tests/peil.test.mjs bewaakt dat). tests/peil.test.mjs koppelt elk Peil-id aan een constante en faalt als een parameter in waarden.json niet is gekoppeld.
Nog open bij Peil (staan als tekst of eigen waarde in index.html):
- ZFRR-voorwaarden (p.fr.gite.zfrr_voorwaarden): HULP_DREMPELS.zfrrWerknemers (minder dan elf werknemers)
- registratienummer-teleservice (landelijke aanvraagdienst, stand van de teleservice)
- kamer-passanten 2027: de vrijstelling van 760 euro (art. 35 bis II CGI) geldt tot en met 31 december 2026; de status voor 2027 is nog niet bevestigd
- fiche de police en rookmelder (alleen tekst in de compliancelijst)
- zwembadbeveiliging (alleen tekst in de compliancelijst)
- btw-signaalgrens: HULP_DREMPELS.btwSignaalOmzet (eigen signaalgrens onder de franchise, geen wettelijke waarde)
- scenariostandaarden (standaardwaarden voor prijs, bezetting en kosten in scenario's)
Zodra Peil een van deze heeft, de waarde in peil-config.js zetten, een koppeling in tests/peil.test.mjs toevoegen en de regel hier schrappen.

## Externe diensten en namen van omgevingsvariabelen
- Adreszoeker data.geopf.fr (geocodage) en het DILA-annuaire (api-lannuaire.service-public.gouv.fr) voor de mairie-opzoeking
- Lettertypen zelf gehost (fonts/), geen Google Fonts
- Favicon: inline data-URI via <link rel="icon"> (anders geeft de browser een 404 op /favicon.ico)
- Geen omgevingsvariabelen, geen sleutels

## Regels en besluiten
- peil-config.js (commentaar): de waarden komen uit Peil en peil/waarden.json is de kopie; bij elke controle alleen PEIL_STAND aanpassen (en peil/waarden.json); tests/peil.test.mjs bewaakt dat het bestand overeenkomt. Deze drie bestanden worden niet door bouwwerk aan de tool gewijzigd, behalve in een Peil-ronde.
- tests/peil.test.mjs (commentaar): peil/waarden.json wordt door de Peil-agent bijgewerkt; na een update laat de test zien welke constante in peil-config.js mee moet.
- Indicatief rekenen: ligt het prognosejaar (exploitatiejaar) na het parameterjaar van de tool (GK.MICRO_JAAR), dan blijft de fiscale poort daarvoor open en rekent de tool met de waarden van het parameterjaar (indicatiefJaren, fiscalGate().indicatief). Alleen die ene poortreden; elke andere reden, ook een prognosejaar vóór het parameterjaar, blijft blokkeren. Overal waar bedragen staan (stap 6, dashboard, dossier in HTML en tekst, vergelijking, widgets) staat het label "Indicatief: berekend met de waarden van <parameterjaar>; de waarden voor <prognosejaar> zijn nog niet vastgesteld." (jaren uit de bestaande functies). Regime-advies, gekozen regime en regimevergelijking hebben dan status Aanname; besluitRegels heeft de rij indicatief (status Aanname, open) zodat Open beslissingen, Waar sta je en het dossier gelijk tellen. De rekenmotor is ongewijzigd; staan er waarden voor het prognosejaar in peil-config.js (MICRO_JAAR), dan is er geen verschil meer en verdwijnt het label vanzelf.
- Geen nieuwe rekenregels of fiscale waarden zonder Peil; bedragen blijven byte-identiek (tests/stappen.test.mjs).

Laatst nagelopen: 6 december 2026 (Peil-ronde) (statussen en voortgang) (statussen waarheidsgetrouw, v22)
