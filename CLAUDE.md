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
- .github/workflows/peil-controle.yml: draait tests/peil.test.mjs bij elke push, wekelijks (maandag) en handmatig
- LICENSE

## Techniek
Statisch, zonder framework, zonder package.json en zonder bouwstap. Tests zijn Node-scripts zonder afhankelijkheden (Node 22 in de workflow). Toestand staat in localStorage (sleutel gitekompas_v1).

## Externe diensten en namen van omgevingsvariabelen
- Adreszoeker api-adresse.data.gouv.fr
- Google Fonts
- Geen omgevingsvariabelen, geen sleutels

## Hoe het live gaat
Niet in de repo vastgelegd (geen vercel.json, CNAME of README). De pagina is statisch.

## Regels en besluiten
- peil-config.js (commentaar): de waarden komen uit Peil en peil/waarden.json is de kopie; bij elke controle alleen PEIL_STAND aanpassen (en peil/waarden.json); tests/peil.test.mjs bewaakt dat het bestand overeenkomt.
- tests/peil.test.mjs (commentaar): peil/waarden.json wordt door de Peil-agent bijgewerkt; na een update laat de test zien welke constante in peil-config.js mee moet.

Laatst nagelopen: 5 november 2026
