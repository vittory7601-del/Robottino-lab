# Prototipo maschera ed espressioni di Robottino

## Obiettivo

Maschera riconoscibile di Robottino con un vero motore emotivo: volto 3D,
effetti grafici in stile manga come livello aggiuntivo e comportamento
modulabile. Prototipo isolato in Robottino Lab: nessuna modifica a
Robottino Adult, nessun merge senza autorizzazione di Betty.

## Stato

Tre modalità originali — **Semplice**, **Con viso**, **Dolce** — con
personalizzazioni esistenti conservate: colori guscio/placca, Dolce con
iride, capelli e bocca Cuoricino/Sorrisetto/Gattino.

Prima evoluzione del motore emotivo (24 dicembre 2026):

- schema `FacePose` parametrico in `src/face-pose.js`, separato da
  rendering e UI, con clamp per canale e sopracciglia anti-confusione;
- catalogo in `src/emotion-engine.js`: Neutro, Felice, Calmo, Sorpreso,
  Triste, le 24 emozioni Fase B (Gioia, Entusiasmo, Tenerezza, Affetto,
  Tristezza, Delusione, Rabbia, Frustrazione, Paura, Preoccupazione,
  Sorpresa, Meraviglia, Curiosità, Interesse, Confusione, Dubbio,
  Concentrazione, Pensiero, Noia, Sonnolenza, Orgoglio, Soddisfazione,
  Imbarazzo, Timidezza) e le azioni held Ascolta/Parla sopra l'emozione;
- intensità 0-100% che interpola neutro→posa su volto, effetti e
  movimento; miscela di due pose nel motore; transizioni con
  durata/easing per emozione; blink e sguardo lookAt sempre attivi;
- effetti manga pilota disegnati in proprio (cuore, punto interrogativo,
  goccia di sudore, lacrima, stellina, segno di rabbia, Z del sonno,
  puntini di pensiero) come SVG parametrici accanto al volto, massimo due;
- pulsanti emozioni raggruppati per famiglia, raggiungibili su mobile
  senza coprire la maschera;
- sinonimi dichiarati per la futura IA, nomi canonici in UI;
- bocca A+B scelta da Betty (24 dicembre 2026): sorrisetto sottile come
  base in Con viso, D morbida con interno scuro e linguetta rosa solo
  per aperture forti, passaggio continuo; bocca sempre interamente
  dentro la maschera, con margine verificato nei test; occhi con arco
  rastremato più sottile, riflesso, palpebra inferiore accennata e
  micro-saccadi;
- ciglia piccole richieste da Betty (24 dicembre 2026): ciuffetti corti
  rastremati agli angoli esterni, discreti a occhi aperti e leggibili a
  occhi chiusi; Con viso discrete, Dolce leggermente più evidenti nel
  colore dei capelli, Semplice senza ciglia; interruttore «Ciglia
  piccole» attivo di default;
- correzioni Betty (24 dicembre 2026): Dolce con sopracciglia piccole
  sottili animate e palpebra solo sopra, piega anime sottile rosa
  chiarissimo con doppia piega leggera (variante B), niente calotta
  sotto; chiudendosi il basso occhio schiaccia leggermente; Con viso
  con occhi a ciambella (anelli
  luminosi con foro scuro e pupilla che segue lo sguardo, concetto come
  Orbit, geometria propria); naso piccolo e triangolare in Con viso e
  Dolce.
- **Semplice occhi RoboEyes** (Betty, 24 dicembre 2026): occhi
  luminosi a rettangolo arrotondato con palpebre come tagli angolati
  sulla forma dell'occhio, concetto ispirato a FluxGarage RoboEyes
  (GPL-3.0: solo concetto, nessuna copia di codice/asset, geometria
  propria). Felice mezzaluna dal taglio basso curvo, Rabbia diagonale
  interno basso, Triste diagonale opposta, Sonnolenza taglio
  orizzontale, Sorpresa più grandi e rotondi, Curiosità asimmetrica,
  blink a linea. Semplice resta senza sopracciglia, bocca, naso e
  ciglia. Palpebre Dolce con fattori di copertura smorzati stile
  Adafruit Monster Eyes (MIT, solo concetto): superficie blu maschera
  che taglia l'occhio, solo sopra delicata con piega sottile, fattore
  sotto solo interno come schiacciamento leggero.

Dettagli, livelli/priorità, regole di miscela e limiti:
`../../decisions/sistema-emotivo-visivo.md`.

## Avvio

Richiede Node.js e npm.

```bash
cd prototypes/maschera-espressioni
npm install
npm run dev
npm test
npm run build
npm run preview
```

Three.js è una dipendenza locale (0.147.0), nessun CDN e nessuna chiamata
a servizi esterni. I test usano `node --test`, senza dipendenze aggiuntive.

## Controlli

- Modalità, colori e opzioni Dolce come prima.
- Emozioni raggruppate per famiglia; Ascolta/Parla sono azioni sopra
  l'emozione corrente.
- Slider intensità 0-100%.
- Trascina per ruotare, pizzica/rotellina per zoom; lo sguardo segue il
  puntatore entro limiti sicuri.

## Limiti e verifiche

- Solo testa/maschera, non il corpo completo.
- Palpebre morfologiche, iridi a forma variabile e bocca articolata non
  sono ancora nella geometria: apertura/curvatura sono approssimate.
- Alcuni effetti legacy restano glyph testuali, da ridisegnare in Fase C.
- UI per emozioni miste non esposta; miscela presente nel motore/test.
- Build, test unitari e screenshot headless eseguiti; resa sul Galaxy A15
  **NON TESTATA** finché Betty non prova sul telefono.
