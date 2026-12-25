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
  sottili animate; palpebra solo sopra (le varianti calotte rosa,
  piega anime B e taglio Adafruit Monster sono state bocciate e
  sostituite dal clip plane qui sotto); chiudendosi il basso occhio
  schiaccia leggermente; Con viso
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
  ciglia. Semplice non bocciata da Betty (24 dicembre 2026): tenere
  com'è finché non dice altro.
- **Dolce palpebre clip plane 3D solo superiore** (scelta di Betty,
  **OK sul telefono Galaxy A15 il 24 dicembre 2026**): dopo i NO a
  calotte rosa, piega anime sottile (variante B) e taglio stile
  Adafruit Monster, le palpebre Dolce sono un piano di clipping 3D per
  occhio (`dolceClipPlanes`, normale (0,-1,0)) che taglia pulito
  l'occhio dall'alto, senza mesh rosa né calotte. Quota interpolata da
  openY 0.17 (aperto) a closedY -0.13 (chiuso) secondo
  `upperCoverage`, piano ricalcolato ogni frame in spazio mondo (segue
  la testa), materiali occhio clonati per occhio con `clippingPlanes`,
  schiacciamento leggero del basso occhio conservato. Le mesh legacy
  delle palpebre restano nel grafo con `visible = false` per rollback
  immediato. Con viso resta con occhi a ciambella e naso piccolo
  triangolare; bocca A+B sempre interamente dentro la maschera.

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
- Fase C effetti manga implementata il 25 dic 2026 (vedi sotto), OK di Betty sul Galaxy A15 il 25 dicembre 2026 alle 12:45 CET.
- UI emozioni miste esposta il 25 dic 2026 (vedi sotto), OK di Betty sul Galaxy A15 il 25 dicembre 2026 alle 12:29 CET.
- **Sopracciglia naturali che toccano le palpebre** (richiesta Betty 24 dic 2026 20:47; correzione 22:07 «toccano le palpebre»; **OK sul telefono Galaxy A15 il 25 dicembre 2026 alle 03:44 CET**): curva morbida rastremata Con viso/Dolce aderente alla palpebra superiore, non alzata verso la testa; scende con chiusura/pesantezza restando a contatto, accompagna sguardo ed emozioni con smorzamento per frame; Semplice senza sopracciglia.
- Build, test unitari e screenshot headless eseguiti. Clip plane Dolce
  provato da Betty sul Galaxy A15 con **OK** (24 dicembre 2026); resa
  generale, fluidità e touch restano da verificare voce per voce sul
  telefono.

- **Bocca neutra vera e sincronizzazione Parla** (correzione Betty
  25 dicembre 2026 03:45 CET; **OK sul telefono Galaxy A15 il
  25 dicembre 2026 alle 10:41 CET**): niente sorrisetto
  permanente. Neutro è linea morbida quasi dritta; sorriso solo emozioni
  positive, frown triste/rabbia/preoccupazione, O sorpresa/paura,
  asimmetria dubbio/confusione, piatta concentrazione/noia/sonnolenza.
  Con viso A+B dentro la maschera conservata, D/linguetta solo aperture
  forti positive; neutro/triste che parla apre ovale sotto linea
  neutra/frown. Dolce Cuoricino/Sorrisetto/Gattino solo accento positivo,
  neutro linea, triste frown, parla piccolo ovale. Parla usa envelope
  visivo simulato con sillabe irregolari, pause e chiusura a fine
  azione; non è lip-sync fonemico senza audio reale.

- **Naso più alto rispetto alla bocca e blink Livello 0** (concetti
  eyeBlink/eyeSquint/eyeWide, nessuna camera/live): provati da Betty
  sul Galaxy A15 insieme alla bocca neutra con **OK il 25 dicembre 2026
  alle 10:41 CET**.

- **Palette pelle Dolce** (Betty 25 dicembre 2026, **OK Galaxy A15 25 dicembre 2026 alle 11:22 CET**): preset tonalità naturali, personalizzato e file palette locale JSON/TXT/CSS; default iniziale allora aspetto attuale, scelta salvata sul dispositivo, ripristina default. Solo superficie Dolce + naso/guance armonizzati.
- **Nuca uniforme smussata** (correzione Betty 25 dicembre 2026, **OK Galaxy A15 25 dicembre 2026 alle 11:22 CET**): volume posteriore sagoma guscio con bevel ampio, niente ovale/gobba separata, retro continuo uniforme; ?rot=gradi imposta rotazione iniziale per verifiche.
- **Occhi Dolce 80%** (Betty 25 dicembre 2026, **OK Galaxy A15 25 dicembre 2026 alle 11:22 CET**): occhi rimpiccioliti del 20% attorno ai centri, iride/pupilla/riflessi/ciglia/clip plane/sopracciglia coerenti; sopracciglia restano a contatto con le palpebre.

- **Default Dolce pelle media** (Betty 25 dicembre 2026, **OK Galaxy A15 25 dicembre 2026 alle 11:24 CET**): senza scelta salvata Dolce parte con preset Medio e Ripristina default torna a Medio; una scelta già salvata viene conservata, blu originale resta selezionabile.

- **Emozioni miste e controlli tempi** (Betty 25 dicembre 2026 11:58 CET, **OK Galaxy A15 25 dicembre 2026 alle 12:29 CET**): primaria + secondaria facoltativa con pesi percentuali normalizzati a 100% e mostrati, preset 70% Felicità+30% Sorpresa / 60% Tristezza+40% Affetto / 50% Curiosità+50% Confusione, intensità globale 0-100%, Ascolta/Parla held sopra la miscela, effetti max due uno per emozione, regole anti-contraddizione spiegate in UI. Controlli: durata 1-30 s, velocità comparsa 0,25×-3×, dissolvenza verso neutro 0-5 s, ritorno automatico (default spento, in pausa con Ascolta/Parla) o manuale. API validata `setMixedEmotion` e `resolveEmotionalState` con pesi/controlli. Test 30/30, build e screenshot headless; OK di Betty sul Galaxy A15.

- **Fase C libreria effetti manga** (Betty 25 dicembre 2026 12:39 CET, **OK Galaxy A15 25 dicembre 2026 alle 12:45 CET**): modulo `src/manga-effects.js` con 18 effetti SVG parametrici originali (cuore, fiorellino, nota, scintille, stellina, esclamazione, interrogativo, spirale, sudore, lacrima, nuvola, rabbia, fulmine, Z, puntini, nuvoletta, linee attenzione, fumetto), niente glyph/emoji legacy. Catalogo chiuso validato, ancora sempre accanto al volto mai sopra maschera/bocca, dimensione/rotazione/velocità/durata/animazione configurabili e clampati, massimo due in miscela/held, intensità scala quantità sotto-segni e dimensione. Sezione UI «Effetti manga» sotto la maschera: attivo/spento, dimensione, velocità, dissolvenza e anteprima catalogo toccabile. API `setEffectControls/setPreviewEffect` e `effectControls` in `resolveEmotionalState`. Test 33/33, build e screenshot headless; OK di Betty sul Galaxy A15.

- **Fase F contratto IA** (OK di Betty sul Galaxy A15, 25 dicembre 2026 20:56 CET): `src/ai-contract.js` valida JSON a catalogo chiuso (primaria/secondaria/pesi/intensità/effetti max due/durata/velocità/dissolvenza/movimento/held), sinonimi, clamp dichiarati, rifiuti ed errori italiani, schema/esempi/prompt IA e simulatore locale incolla JSON con preset. Nessuna rete, chiave o camera. API `validateAIContract/resolveAIContract/applyAIContract` in `window.__robottinoLab`.
