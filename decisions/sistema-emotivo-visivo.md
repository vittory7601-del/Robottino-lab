# Sistema emotivo visivo di Robottino — decisione progettuale

**Stato:** specifica di progetto e base per prototipi isolati  
**Branch di lavoro:** `feature/maschera-rifatta`  
**Ambito:** Robottino Lab. Robottino Adult è soltanto fonte di riferimento e non va modificato.

## Obiettivo
Costruire un linguaggio emotivo visivo, non una raccolta di faccine. Ogni stato deve coordinare volto 3D, effetti grafici in stile manga e comportamento/animazione.

## Identità da preservare
La maschera 3D di Robottino resta il soggetto principale. Gli elementi manga sono un livello aggiuntivo: non trasformare il personaggio in un clone manga o di Pinu-bot. Conservare le tre modalità di maschera e le personalizzazioni esistenti.

## Riferimenti da studiare
- [Pinu-bot](https://github.com/pauljohnberry/pinu-bot): riferimento principale per composizione a livelli, personaggi configurabili, simboli ed effetti. La licenza del repository è MIT; se si riutilizza codice, conservare le note di copyright e licenza richieste.
- [Kaia Face.js](https://github.com/kaiaai/kaia-face.js): studiare varietà delle espressioni, componenti facciali e transizioni. Verificare licenza e dipendenze prima di riutilizzare codice.
- [Orbit](https://github.com/dinosaurmike/Orbit): studiare architettura dell'assistente, interazione vocale e collegamento tra intenzione e reazione del personaggio. Non trasferire automaticamente la sua architettura Android nel prototipo web.
- [Robottino Adult — maschera originale](https://github.com/vittory7601-del/robottino-adult/blob/main/app/src/avatar/scheda-personalizzazione-v23.html): fonte da consultare per preservare le tre modalità e le personalizzazioni. Non modificarlo.
- [Robottino Lab](https://github.com/vittory7601-del/Robottino-lab): repository di sviluppo isolato.

## Modello espressivo a tre livelli
1. **Volto:** occhi, iridi/pupille, palpebre, sopracciglia, bocca, guance, naso, inclinazione e orientamento della testa. I componenti devono essere controllabili separatamente.
2. **Effetti:** cuori, stelline, scintille, gocce di sudore, lacrime, punti interrogativi/esclamativi, nuvolette, segni di rabbia/confusione, linee di tensione e movimento.
3. **Comportamento:** postura, piccoli movimenti, velocità, durata, comparsa/dissolvenza e ritorno allo stato neutro.

## Intensità e combinazioni
Ogni emozione deve poter essere modulata da 0 a 100%. L'intensità deve incidere coerentemente su volto, dimensione/quantità degli effetti e ampiezza del movimento. Parametri separati: intensità, velocità di comparsa, durata e dinamica. Prevedere emozione primaria e secondaria con pesi distinti, evitando combinazioni visivamente contraddittorie.

## Famiglie iniziali
Gioia/entusiasmo; affetto/tenerezza; tristezza/delusione; rabbia/frustrazione; paura/preoccupazione; sorpresa/meraviglia; curiosità/attenzione; confusione/dubbio; pensiero/concentrazione; noia/stanchezza/sonno; orgoglio/soddisfazione; imbarazzo/timidezza. Il primo prototipo conserva i sei stati già presenti (felice, calmo, sorpreso, triste, ascolta, parla) e li estende gradualmente.

## Direzione tecnica
Il motore emotivo deve essere indipendente dall'interfaccia e dall'IA. L'IA invierà un'intenzione strutturata (emozione primaria/secondaria, intensità, effetti, durata, velocità, movimento); il motore la tradurrà in proprietà visive. Le definizioni devono essere dati modulari, non logica duplicata nei pulsanti.

## Metodo
1. Audit della maschera e mappa dei componenti.
2. Catalogo delle emozioni e delle trasformazioni facciali.
3. Libreria degli effetti manga e regole di posizionamento.
4. Motore d'intensità, combinazioni e transizioni.
5. Prototipo interattivo e verifiche visive su telefono/desktop.
6. Solo dopo verifica, proposta d'integrazione.

## Vincoli di lavoro
- Lavorare su branch dedicati.
- Nessuna modifica a `main`, nessun merge senza autorizzazione esplicita.
- Nessuna modifica a Robottino Adult.
- Verificare licenze, provenienza e compatibilità prima di copiare codice o asset.
- Non dichiarare test/build/dispositivi verificati se non sono stati realmente eseguiti.

## Prima evoluzione implementata (24 dicembre 2026)

Incremento sul branch `feature/maschera-rifatta`, senza merge e senza
modifiche a Robottino Adult.

### Mappa dei componenti (Fase A)
Schema `FacePose` in `prototypes/maschera-espressioni/src/face-pose.js`,
separato da rendering e UI. Canali indipendenti: occhi per lato (apertura,
larghezza, altezza, inclinazione, posizione, arco/punto, ribaltamento),
sguardo/pupille, iridi (dimensione/luminosità), palpebre (blink, wink,
pesantezza), sopracciglia (altezza, inclinazione interno/esterno, curvatura,
lunghezza, spessore, distanza dall'occhio), bocca (curvatura, apertura,
larghezza, asimmetria, posizione, forma a O), guance (rossore/dimensione),
naso (scala/inclinazione), testa (tilt, pitch, yaw, micro-bob/sway) e
ampiezza di movimento. Canali non previsti da una modalità restano inerti
(es. bocca in Semplice, iride fuori da Dolce): il catalogo resta unico.

Sopracciglia anti-confusione: arco sottile affusolato, spessore massimo
0,35 (frazione dell'altezza occhio), lunghezza massima 1,15, distanza
minima dall'occhio garantita da clamp; mai ovali chiusi né punti.

### Catalogo (Fase B)
Neutro, Felice, Calmo, Sorpreso, Triste, le 24 emozioni Fase B (Gioia,
Entusiasmo, Tenerezza, Affetto, Tristezza, Delusione, Rabbia, Frustrazione,
Paura, Preoccupazione, Sorpresa, Meraviglia, Curiosità, Interesse,
Confusione, Dubbio, Concentrazione, Pensiero, Noia, Sonnolenza, Orgoglio,
Soddisfazione, Imbarazzo, Timidezza) come pose numeriche distinte con tempi
(transizione, easing, intervallo blink), effetti ammessi e movimento.
Ascolta e Parla sono azioni held sopra l'emozione di base. Sinonimi
dichiarati (`EMOTION_SYNONYMS`) per il vocabolario della futura IA; la UI
mostra solo i nomi canonici, raggruppati per famiglia.

### Livelli e priorità
1. Emozione di base persistente. 2. Azione held (Ascolta/Parla) composta
sopra la base, bocca guidata dall'azione; Parla ha precedenza su Ascolta.
3. Strati sempre attivi: blink con intervallo per emozione, sguardo
lookAt limitato (segue puntatore/touch), overlay parlato, micro-movimenti.
4. Effetti manga accanto al volto, massimo due contemporanei.

### Intensità, miscela, transizioni
Intensità 0-100% interpola neutro→posa su tutti i canali e scala
dimensione/quantità degli effetti e ampiezza dei movimenti. Miscela di due
pose con pesi normalizzati e clamp; regole anti-contraddizione: curvatura
bocca e inclinazione interna sopracciglia seguono l'emozione dominante se
i segni sono opposti, pesantezza palpebre prende il massimo, il resto è
media pesata. Transizioni posa→posa con durata ed easing per emozione,
ritorno al neutro incluso.

### Effetti manga pilota
Cuore, punto interrogativo, goccia di sudore (più lacrima, stellina, segno
di rabbia, Z del sonno, puntini di pensiero) disegnati in proprio come SVG
parametrici: ancora accanto al volto, dimensione, rotazione, velocità,
durata, intensità, entrata/uscita. Nessuna emoji di sistema per i pilota,
nessuna grafica copiata da Pinu-bot/Kaia/Orbit (concetti riscritti;
licenze MIT/Apache-2.0 note nel passaggio di consegne).

### Cosa resta rigido / limiti onesti
- La geometria Three.js esistente consente variazioni di forma/posizione
  per occhi, sopracciglia, bocca, guance, naso e testa, ma non palpebre
  morfologiche vere, iridi a forma variabile o bocca articolata: apertura
  e curvatura sono approssimate con scala/rotazione dei componenti attuali.
- Alcuni effetti legacy restano glyph testuali (scintille, esclamazione,
  linee di attenzione, fumetto): da ridisegnare in proprio nella libreria
  manga completa (Fase C).
- UI emozioni miste non esposta: la miscela esiste nel motore e nei test.
- Contratto IA (Fase F) preparato come `resolveEmotionalState` validato
  contro catalogo chiuso, non ancora collegato a un'IA.
- Resa sul Galaxy A15 NON TESTATA.

### Prossimi passi
Fase C libreria manga completa e vignette; UI per emozioni miste (Fase E);
palpebre/iridi morfologiche se la prova telefono lo richiede; contratto IA
Fase F; confronto visivo diretto con la maschera originale.

## Bocca A+B e occhi (scelta di Betty, 24 dicembre 2026)
Betty ha dato NO alla bocca della prima evoluzione e scelto «A+B: sorrisetto sottile, D morbida solo per aperture forti». In Con viso la base è un piccolo arco luminoso sottile, subordinato agli occhi; la D morbida con interno scuro, contorno sottile e linguetta rosa compare solo per aperture forti (passaggio continuo guidato da `open`, D in dissolvenza tra 0,38 e 0,62, mai per frown o forma O; la O resta anello a contorno con interno scuro). Vincolo assoluto di Betty: la bocca deve stare sempre interamente dentro la maschera/placca facciale, con margine interno verificato da `mouthInsideMask()` nei test per tutto il catalogo a intensità 100 e apertura massima. Dolce conserva Cuoricino/Sorrisetto/Batino, solo più sottili e alti; Semplice senza bocca. Occhi migliorati senza stravolgerli: arco più sottile con estremità rastremate, riflesso, accenno palpebra inferiore, micro-saccadi, blink non totale in Dolce; sopracciglia mai una seconda coppia di occhi.

## Ciglia piccole (richiesta di Betty, 24 dicembre 2026)
Betty ha chiesto di provare piccole ciglia, soprattutto quando gli occhi sono chiusi. Canale `eyelashes` in `FacePose` (quantità, lunghezza, curvatura, con clamp) e `eyelashRenderParams()`: ciuffetti corti rastremati disegnati per Robottino agli angoli esterni della palpebra superiore, discreti a occhi aperti e leggibili a occhi chiusi (blink, wink, pesantezza, archi felici), seguendo palpebra, sguardo e testa. Con viso discrete, Dolce leggermente più evidenti e nel colore dei capelli, Semplice senza ciglia per non confondere gli occhi piccoli e ravvicinati. Interruttore «Ciglia piccole» in interfaccia, attivo di default. Mai sopracciglia né seconda coppia di occhi; sempre aderenti al volto e dentro la maschera.

## Dolce sopracciglia/palpebre, occhi ciambella, naso triangolare (Betty, 24 dicembre 2026)
Dopo il NO a bocca+ciglia Betty ha precisato: la maschera Dolce non aveva
sopracciglia né palpebre animate; gli occhi di Con viso vanno provati a
ciambella come Orbit; il naso va più piccolo e triangolare.
- **Dolce**: sopracciglia piccole e sottili in marrone caldo, davanti alla
  frangia per leggersi, animate dagli stessi canali sopracciglia del motore
  ma più dolci (mai seconda coppia di occhi, distinte dalle ciglia).
  Palpebre: Betty ha giudicato orribili le calotte rosa sopra/sotto e
  scelto la variante B «piega anime sottile» con palpebra solo sopra:
  piega sottile rosa chiarissimo con doppia piega leggera e linea ciglia
  curva, niente calotta sotto; a occhi aperti piega delicata, blink e
  Sonnolenza chiudono puliti scendendo, e chiudendosi la parte bassa
  dell'occhio si schiaccia leggermente verso l'alto incontro alla
  palpebra (`dolceLidRenderParams()`: `upperCoverage` clampata,
  `lowerCoverage` 0, `lowerSquash` leggero clampato, `foldOpacity`).
- **Con viso**: occhi a ciambella, due anelli luminosi regolari con foro
  centrale scuro e piccola pupilla che segue lo sguardo nel foro
  (`donutEyeRenderParams()`, canale `eyeRing` con clamp). Concetto come
  Orbit, geometria disegnata per Robottino, nessuna copia. Blink/wink
  schiacciano l'anello in linea chiusa, gli archi felici restano archi,
  la sorpresa ingrandisce gli anelli. Semplice invariata con i suoi
  piccoli occhi a punto; ciglia piccole restano, soprattutto a occhi chiusi.
- **Naso**: piccolo triangolo morbido con angoli arrotondati e punta in
  basso (`noseRenderParams()`, canale `nose.point`), chiaramente più
  piccolo del vecchio ovale, in Con viso luminoso e in Dolce rosa più
  piccolo ancora, sempre dentro la maschera. Semplice senza naso.
Bocca A+B dentro la maschera, catalogo 31 emozioni, intensità, effetti
manga e UI invariati.


## Semplice occhi stile RoboEyes (Betty, 24 dicembre 2026)

Betty: «Nella maschera semplice prendi più spunto a FluxGarage per gli
occhi». Riferimento FluxGarage RoboEyes, licenza GPL-3.0: solo concetto,
nessuna copia di codice o asset, geometria e mappatura proprie. In
Semplice gli occhi diventano forme luminose morbide a rettangolo
arrotondato/ovale verticale, piccole e ravvicinate, con palpebre come
tagli angolati sulla forma dell'occhio (canale `simpleEyeL/R` in
`FacePose`: tagli sopra/sotto, inclinazioni per lato, curvatura del
taglio basso, raggio angoli, con clamp; `simpleEyeRenderParams()`
combina canale esplicito e mappatura dalle pose esistenti). Felice/Gioia
mezzaluna dal taglio basso curvo, Rabbia diagonale con interno basso,
Triste diagonale opposta, Sonnolenza/Stanchezza tagli orizzontali,
Sorpresa più grandi e rotondi, Curiosità asimmetria leggera, Calmo
morbidi, blink chiude a linea e wink un occhio solo. Semplice resta
senza sopracciglia, bocca, naso e ciglia; Con viso non cambia.

Nello stesso passo, su aggiunta di Betty («per le palpebre dolce prendi
spunto di Adafruit Monster» dopo il NO alla variante B), le palpebre
Dolce prendono spunto concettuale da Adafruit Monster Eyes (MIT:
fattori di copertura palpebra 0-1 smorzati, nessuna copia di asset):
fattori sopra/sotto smorzati nel renderer (`dampFactor()`) che tagliano
l'occhio in modo fluido. Visivamente solo sopra delicata: superficie
palpebra blu maschera, così legge come taglio e non calotta rosa, con
piega anime sottile rosa chiarissimo e linea ciglia a chiusura; niente
calotta sotto, il fattore sotto è solo interno come schiacciamento
leggero del basso occhio chiudendosi.

## Dolce palpebre clip plane 3D solo superiore (scelta e OK di Betty, 24 dicembre 2026)

Dopo i NO alle calotte rosa sopra/sotto, alla variante B «piega anime
sottile» e al taglio con fattori smorzati stile Adafruit Monster, Betty
ha scelto esplicitamente la variante **A) clip plane 3D solo superiore**
per le palpebre Dolce e il 24 dicembre 2026 alle 20:37 CET ha dato
**OK sul telefono** (Galaxy A15, file HTML unico offline) alla versione
con clip plane. Questa è la soluzione Dolce approvata; non riproporre le
varianti bocciate.

Implementazione in `src/main.js` (solo rendering, motore e catalogo
invariati): `renderer.localClippingEnabled = true`; un `THREE.Plane` per
occhio (`dolceClipPlanes[2]`, normale (0,-1,0)); materiali delle parti
dell'occhio Dolce (contorno, bianco, iride, pupilla, riflesso) clonati
per occhio e collegati al piano corrispondente (`clippingPlanes`,
`clipShadows`); piano ricalcolato ogni frame in spazio mondo dalla
posizione dell'occhio, così segue tilt/pitch/yaw della testa; quota del
piano interpolata da **openY 0.17** (aperto) a **closedY -0.13**
(chiuso) in base a `upperCoverage` di `dolceLidRenderParams()`, con
smorzamento esistente; `irisDim` applicato ai materiali iride clonati;
schiacciamento leggero del basso occhio chiudendosi conservato. Niente
mesh rosa né calotte: l'occhio viene tagliato pulito dall'alto.

Le mesh legacy delle palpebre Dolce (calotta superiore, bordo, pieghe)
restano nel grafo con `visible = false` per rollback immediato: per
tornare indietro basta riattivarle e disattivare l'aggiornamento dei
piani di clipping.

Stato maschere al 24 dicembre 2026 sera, dopo l'OK:
- **Dolce**: clip plane 3D solo superiore, OK Betty sul telefono;
  sopracciglia piccole sottili animate e piccole ciglia conservate.
- **Semplice**: occhi stile FluxGarage RoboEyes (tagli angolati), non
  bocciata da Betty; tenere com'è finché non dice altro (nessun OK
  esplicito separato registrato).
- **Con viso**: occhi a ciambella stile Orbit e naso piccolo
  triangolare, accettati finora.
- **Bocca**: A+B, sempre interamente dentro la maschera (vincolo
  assoluto di Betty), invariata.

## Sopracciglia naturali che toccano le palpebre (OK di Betty, 25 dicembre 2026)

Richiesta di Betty del 24 dicembre 2026 alle 20:47: «Primo dobbiamo
fare quello che abbiamo fatto alle palpebre alle sopracciglia. Devono
essere più naturali e accompagnare i movimenti».

Implementato localmente sopra la testa pubblicata `eb09d84`. Betty ha
dato **OK sul telefono il 25 dicembre 2026 alle 03:44 CET**
(«OK sopracciglia toccano palpebre»): soluzione approvata, pronta
per la pubblicazione sul branch; non riproporre le posizioni alzate
verso la testa bocciate il 24 dicembre.

- Sopracciglia Con viso e Dolce come curva morbida rastremata
  (nastro con spessore variabile, estremità fini, arco interno/esterno
  da `browRenderParams()` in `face-pose.js`), mai segmenti rigidi
  ruotati, mai seconda coppia di occhi, distinte da ciglia e frangia.
- Accompagnano i movimenti con smorzamento per frame come le
  palpebre: scendono e si appiattiscono leggermente con
  blink/wink/pesantezza (in Dolce guidate dal fattore clip plane),
  salgono con sguardo in alto e sorpresa, interno giù in rabbia,
  interno su in tristezza, asimmetria in curiosità/dubbio.
- Betty ha corretto la posizione (21:58/22:05) e chiarito alle
  22:07: «Non devi alzarle devi spostarle che toccano le
  palpebre». Alzata annullata: sopracciglia aderenti alla
  palpebra superiore (Dolce appena sopra linea clip plane, Con
  viso appena sopra anello occhio), scendono con
  chiusura/pesantezza restando a contatto, senza coprire occhi
  né sembrare ciglia/secondi occhi. Approvato da Betty con OK
  il 25 dicembre 2026 alle 03:44 CET.
- Semplice resta senza sopracciglia. Dolce clip plane OK, Con viso
  ciambella, bocca dentro la maschera e ciglia invariati.
- Test 19/19, build PASS, screenshot headless ispezionati; provato
  da Betty sul Galaxy A15 (file unico offline) con **OK** il
  25 dicembre 2026 alle 03:44 CET.

## Bocca neutra vera e sincronizzazione Parla (OK di Betty, 25 dicembre 2026)

Betty ha segnalato il 25 dicembre 2026 alle 03:45 CET che la bocca
restava con il sorrisetto anche da triste: deve essere neutra a riposo,
modificarsi con le emozioni e sincronizzarsi quando parla. Implementato
localmente sopra lo stato con sopracciglia che toccano le palpebre
approvate da Betty e provato da Betty sul Galaxy A15 (file unico
offline) con **OK bocca, naso alto e blink il 25 dicembre 2026 alle
10:41 CET**; soluzione approvata, pronta per pubblicazione sul branch.

- **Base neutra vera**: `NEUTRAL_POSE.mouth.curve = 0`; in Con viso la
  forma A è una linea sottile quasi dritta a curvatura zero
  (`arcDepth` quasi zero), sorriso solo con curvatura positiva
  (Felice/Gioia/Affetto/Orgoglio ecc.), frown con curvatura negativa
  (Triste/Tristezza/Delusione/Rabbia/Frustrazione/Preoccupazione),
  O per Sorpresa/Paura, asimmetria per Dubbio/Confusione/Curiosità,
  piatta per Concentrazione/Pensiero/Noia/Sonnolenza. Intensità 0 è
  esattamente neutra, 100 è la posa emotiva; transizioni continue
  emozione→emozione e ritorno al neutro.
- **A+B conservata**: D morbida con linguetta solo per aperture forti
  positive; sempre interamente dentro la maschera. Parlare da neutro o
  triste apre un ovale morbido scuro sotto la linea neutra/frown, senza
  linguetta e senza diventare sorrisetto/D sorridente.
- **Dolce**: Cuoricino/Sorrisetto/Gattino restano personalizzazione, ma
  come accento solo per emozioni positive. Neutro mostra linea morbida
  quasi dritta, triste mostra frown, parlare apre piccolo ovale con la
  linea emotiva ancora leggibile. Semplice resta senza bocca.
- **Ascolta/Parla non sovrascrivono più la bocca** con una posa fissa:
  Ascolta attenua la bocca emotiva verso neutro attento; Parla conserva
  curvatura/asimmetria dell'emozione di base. Triste+Parla quindi apre
  sotto curvatura triste/neutra, mai con sorrisetto.
- **Sincronizzazione visiva Parla**: envelope simulato
  (`speakingMouthParams()`) con aperture irregolari tipo sillabe,
  ampiezza/larghezza/rotondità variabili, pause brevi di frase e blend
  smorzato in inizio/fine così la bocca si apre e si chiude senza
  restare D/sorrisetto fisso. Limite onesto: senza segnale audio reale
  è sincronizzazione visiva simulata dell'overlay Parla/TTS, non
  lip-sync fonemico.
- Verifiche locali: test catalogo bocca neutra/triste/felice/rabbia/
  sorpresa/intensità, envelope Parla con pause e triste+Parla, Dolce
  neutra/triste/parla; build e screenshot headless. Provata da Betty
  sul Galaxy A15 con **OK il 25 dicembre 2026 alle 10:41 CET**.


## Naso più alto + blink Livello 0 (OK di Betty, 25 dicembre 2026)
Betty: «il naso devi metterlo più in alto rispetto la bocca» e «Fai tu come reputi meglio» sull'esplorazione Blender/ARKit. Decisione Vera Livello 0: coefficienti eyeBlink/eyeSquint/eyeWide solo riferimento concettuale per tarare curve, nessuna camera/MediaPipe/ARKit live, nessuna copia codice. Naso triangolare Con viso y -0.335, Dolce y -0.355, distanza dalla bocca aumentata, dentro maschera. Blink leggero rapido, pesante lento, sonnolenza parziale prolungata, squint leggero basso, wide sorpresa riduce coverage, damping naturale. Provato da Betty sul Galaxy A15 insieme alla bocca neutra con **OK il 25 dicembre 2026 alle 10:41 CET**; pronto per pubblicazione sul branch.

## Nuca riempita (prima versione NO di Betty, sostituita, 25 dicembre 2026)
Betty: «La testa dietro la nuca c'è uno spazio vuoto riempilo». Causa: guscio cornice estrusa con apertura frontale, dietro cavo e piastra blu visibile. Prima versione volume ellissoidale morbido HeadBackFill: Betty NO, sostituita dalla nuca uniforme sotto, da non riproporre come volume separato. Parametro ?rot=gradi per verifiche headless fronte/lato/dietro.

## Palette pelle Dolce + nuca uniforme (OK di Betty, 25 dicembre 2026)
Betty: «Nella maschera dolce permetti di caricare una palette color pelle e lasciala di default» e, sulla nuca, NO al volume separato: «Dietro deve essere tutto più smussato e uniforme».
- Palette pelle solo Dolce: preset Porcellana, Chiaro, Medio chiaro, Medio, Dorato, Scuro, Ebano, colore personalizzato e caricamento file locale JSON/TXT/CSS con colori #rgb/#rrggbb validati. Applica alla superficie viso Dolce e armonizza naso/guance; capelli, occhi, bocca e identità invariati. Default iniziale allora aspetto attuale; scelta salvata in localStorage sul dispositivo, pulsante Ripristina default. UI discreta nelle opzioni Dolce sotto la maschera.
- Nuca rimodellata: niente ellissoide/gobba separata; volume posteriore con sagoma arrotondata della famiglia del guscio, bevel ampio, sovrapposto alla cornice per superficie posteriore continua uniforme e transizioni lato morbide, maschera frontale invariata.
- Test 24/24, build e screenshot headless palette/rotazione; provate da Betty sul Galaxy A15 insieme agli occhi Dolce -20% con **OK il 25 dicembre 2026 alle 11:22 CET**.

## Occhi Dolce rimpiccioliti del 20% (OK di Betty, 25 dicembre 2026)
Betty: «Nella maschera dolce rimpicciolisci gli occhi del 20 percento». Scala unica `DOLCE_EYE_SCALE = 0.80` attorno ai centri esistenti: contorno, bianco, iride, pupilla, riflessi e stelline scalati insieme; corsa clip plane 0.17→-0.13 ridotta a 0.136→-0.104; radici/lunghezza ciglia e lunghezza/spessore/corsa sopracciglia proporzionati, base sopracciglia abbassata sul nuovo bordo palpebra così restano a contatto e accompagnano blink/emozioni. Palette pelle Dolce di default e nuca uniforme incluse nel file di prova. Test 25/25, build e screenshot prima/dopo; provati da Betty sul Galaxy A15 con **OK occhi Dolce -20%, palette e nuca il 25 dicembre 2026 alle 11:22 CET**; pronti per pubblicazione sul branch.


## Default Dolce pelle media (OK di Betty, 25 dicembre 2026)
Betty: «Ora vorrei che il colore di default della maschera Dolce sia pelle media». Il preset **Medio** (`#c68642`) diventa default: senza scelta salvata la maschera Dolce parte in pelle media e **Ripristina default** torna a Medio rimuovendo la scelta salvata. Una scelta già salvata sul dispositivo (altro preset, personalizzato o palette caricata) viene conservata e non sovrascritta; il vecchio blu resta selezionabile come «Blu originale». Altre palette, colore personalizzato e caricamento file invariati. Implementato localmente sopra occhi Dolce -20%/palette/nuca OK; provato da Betty sul Galaxy A15 con **OK default pelle media il 25 dicembre 2026 alle 11:24 CET**; pronto per pubblicazione sul branch dopo la pubblicazione occhi Dolce -20% in corso.

## Emozioni miste e controlli tempi (OK di Betty, 25 dicembre 2026)
Betty: «Continua emozioni miste e controlli» (25 dic 2026 11:58 CET), sopra la base pubblicata `93cc187`, `main` intatta, nessun merge; provati da Betty sul Galaxy A15 con **OK emozioni miste e controlli il 25 dicembre 2026 alle 12:29 CET**; pronti per pubblicazione sul branch.
- UI sotto la maschera, Robottino in primo piano: primaria dai pulsanti Espressioni, secondaria facoltativa da menu raggruppato per famiglia, slider peso primaria/secondaria con percentuali sempre normalizzate a 100% e mostrate (70+70 diventa 50/50 dichiarato).
- Preset Betty: 70% Felicità (Gioia) + 30% Sorpresa, 60% Tristezza + 40% Affetto, 50% Curiosità + 50% Confusione.
- Motore: `createMixedIntent`/`resolveMixedIntent` validati catalogo chiuso (primaria/secondaria solo emozioni, Ascolta/Parla solo in `action` held sopra la miscela, bocca emotiva conservata); posa miscelata con pesi veri poi intensità globale 0-100% neutro→miscela; effetti max due, uno per emozione (azione held prende il secondo slot), accanto al volto.
- Regole anti-contraddizione esistenti mostrate in UI in un riquadro apribile: bocca/sopracciglia opposte vince il peso maggiore in proporzione alla differenza, pesantezza palpebre prende il massimo, altri canali media pesata entro i limiti maschera.
- Controlli tempi validati/clampati (`normalizeTimingControls`): durata emozione 1-30 s, velocità comparsa 0,25×-3× sulla transizione, dissolvenza verso neutro 0-5 s, ritorno automatico al neutro dopo la durata (spento di default) oppure manuale con pulsante «Torna al neutro ora». Il ritorno automatico si mette in pausa mentre Ascolta/Parla è attivo e lo dichiara; toccare di nuovo Ascolta/Parla lo rilascia.
- API stato validata estesa: `resolveEmotionalState` con pesi/controlli e `window.__robottinoLab.setMixedEmotion/applyMixedPreset/setSecondaryEmotion/setMixWeights/setTimingControls/returnToNeutral`; `getState` espone secondaria, pesi, controlli, riepilogo miscela e ritorno pendente. Parametri anteprima `?primaria=&secondaria=&peso=&intensita=&azione=&durata=&velocita=&dissolvenza=&ritorno=auto` per verifiche headless.
- Verifiche locali: test 30/30, build PASS, screenshot headless 390×844 dei tre preset, Parla sopra miscela e sezioni controlli, ritorno automatico verificato headless (durata 1 s → Neutro; con Parla resta in pausa). Galaxy A15: OK di Betty 25 dicembre 2026 alle 12:29 CET.

## Fase C libreria effetti manga (OK di Betty, 25 dicembre 2026)
Betty: «Continua Fase C effetti manga» (25 dic 2026 12:39 CET), sopra la base
pubblicata `042b543`, `main` `31eeff7` intatta, nessun merge. Betty ha dato
OK sul Galaxy A15 il 25 dicembre 2026 alle 12:45 CET.
- Nuovo modulo separato `src/manga-effects.js`: libreria modulare con grafica
  propria coerente, SVG parametrici originali (nessuna emoji di sistema,
  nessuna grafica copiata, nessun glyph testuale). Sostituiti i legacy
  scintille/esclamazione/linee di attenzione/fumetto; rimossi i duplicati
  glyph rabbia/sonno/attenzione.
- Catalogo chiuso di 18 effetti: cuore, fiorellino, nota musicale, scintille,
  stellina, esclamazione, punto interrogativo, spirale di confusione, goccia
  di sudore, lacrima, nuvola, segno di rabbia, fulmine, Z del sonno, puntini
  di pensiero, nuvoletta di pensiero, linee di attenzione, fumetto. Ogni
  effetto dichiara etichetta, famiglia, colore, ancora, dimensione, rotazione,
  velocità, durata e animazione (float/pop/pulse/shake/drift/spin/bounce).
- Regole nel modulo, non nei chiamanti: nomi fuori catalogo rifiutati; ancora
  sempre nelle bande laterali accanto al volto, mai sopra maschera/bocca;
  dimensione/rotazione/velocità/durata/animazione configurabili con override
  validati e clampati; massimo due effetti insieme anche in miscela e con
  Ascolta/Parla held (l'azione prende uno slot).
- Intensità scala quantità e dimensione: 0 = nessun effetto, delicata = un
  segno, chiara = fino a due; i sotto-segni parametrici crescono 1→2→3
  (es. scintille, cuori, Z) e la dimensione cresce con l'intensità.
- Assegnazioni emozioni aggiornate in coerenza: tenerezza cuore+fiorellino,
  entusiasmo nota+stellina, delusione nuvola+sudore, rabbia segno+fulmine,
  confusione spirale+interrogativo, pensiero nuvoletta+puntini, noia
  nuvola+puntini, sonnolenza Z+nuvola, soddisfazione fiorellino+scintille,
  concentrazione linee di attenzione.
- Controlli globali validati (`normalizeEffectControls`): effetti attivi/
  spenti, dimensione 50-180%, velocità 0,25×-3×, dissolvenza 0-3 s; integrati
  in intenti, miscela e `resolveEmotionalState` come `effectControls`.
- UI discreta sotto la maschera, Robottino in primo piano: sezione «Effetti
  manga» con interruttore, slider dimensione/velocità/dissolvenza e anteprima
  catalogo raggruppata per famiglia; toccare un effetto lo mostra accanto al
  volto, toccarlo di nuovo o cambiare emozione torna all'emozione. API
  `window.__robottinoLab.setEffectControls/setPreviewEffect`, `getState`
  espone controlli e anteprima; parametri `?effetto=&effetti=off` per verifiche.
- Verifiche locali: test 33/33, build PASS, screenshot headless catalogo/
  emozioni/miscela. Galaxy A15: OK di Betty 25 dicembre 2026 alle 12:45 CET.

## Fase F contratto IA (OK di Betty, 25 dicembre 2026)
Betty: «Continua contratto IA Fase F» sopra base pubblicata `6311d32`, main `31eeff7` intatta, nessun merge. Modulo separato `src/ai-contract.js`: input oggetto/JSON validato catalogo chiuso per primaria, secondaria, pesi normalizzati, intensità 0–100, effetti manga max due, durata, velocità, dissolvenza, ritorno automatico, movimento e held Ascolta/Parla; sinonimi italiani/inglesi dichiarati, clamp con avvisi, campi/tipi/nomi non consentiti rifiutati con errori italiani, anti-contraddizione esistente segnalata. API `validateAIEmotionContract`, `resolveAIEmotionContract`, schema JSON, tre esempi e prompt pronto per IA. UI simulatore locale incolla JSON, preset, valida/applica, copia prompt/schema; nessuna rete, chiave o camera. Betty ha dato OK sul Galaxy A15 il 25 dicembre 2026 alle 20:56 CET; pronto per pubblicazione sul branch.
