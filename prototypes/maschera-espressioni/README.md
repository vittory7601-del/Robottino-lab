# Prototipo maschera ed espressioni di Robottino

## Obiettivo

Riprodurre in Robottino Lab la maschera riconoscibile di Robottino Adult e rendere le espressioni facciali controllabili in modo indipendente. Il prototipo è isolato: nessuna modifica al repository Robottino Adult.

## Fonte originale

Repository sorgente: `vittory7601-del/robottino-adult`

File consultato: `app/src/avatar/scheda-personalizzazione-v23.html` (branch predefinito del repository sorgente).

Sono state recuperate le misure e le geometrie della variante **“Con viso”**:
- testa/cornice arrotondata con apertura frontale;
- piastra blu incassata;
- bordo peluche indipendente;
- occhi ad arco o a punto;
- sopracciglia, nasino, sorriso, bocca aperta e bocca a O;
- sei preset originali con interpolazione morbida.

La ricostruzione mantiene le coordinate e le dimensioni principali lette dalla sorgente. Il prototipo riproduce per ora la testa e la maschera, non il corpo completo né la variante “Dolce”.

## Avvio

Richiede Node.js e npm.

```bash
cd prototypes/maschera-espressioni
npm install
npm run dev
```

Per creare la build:

```bash
npm run build
npm run preview
```

Three.js è una dipendenza locale del progetto (versione 0.147.0); non viene caricato da CDN. Anche i font usano la dotazione di sistema: il prototipo non richiede chiamate a servizi esterni.

## Controlli

- Seleziona una delle sei espressioni originali.
- Trascina sulla maschera per ruotarla.
- Usa rotellina o gesto di pinch per avvicinare/allontanare.

## Espressioni

`felice`, `calmo`, `sorpreso`, `triste`, `ascolta`, `parla`.

I parametri derivano da `expressionPresets` e `updateFace(dt, time)` nella sorgente originale. La bocca “Parla” conserva l'animazione di apertura/chiusura.

## Limiti e verifiche

- Ricostruzione iniziale della sola maschera “Con viso”; non include ancora il corpo, la variante “Dolce”, effetti Kaia/Pinu-bot o tracking Orbit.
- La fedeltà è stata ricavata da geometrie e coordinate della sorgente; serve ancora confronto visivo diretto con l'avatar completo.
- Il codice è stato aggiunto al branch `feature/maschera-espressioni`.
- **Non è stata eseguita una build né una prova su desktop o telefono in questa sessione.** Non dichiarare il prototipo verificato finché tali prove non vengono fatte.
- Nessun file è stato modificato nel repository Robottino Adult.
