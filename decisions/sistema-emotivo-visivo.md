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
