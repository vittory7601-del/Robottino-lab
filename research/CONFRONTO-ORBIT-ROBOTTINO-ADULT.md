# Confronto tecnico iniziale: Orbit e Robottino Adult

**Data dell'analisi:** 24 dicembre 2026  
**Ambito:** lettura dei repository e dei sorgenti disponibili; non è stata eseguita una build, un test su telefono o una prova con ESP32.  
**Scopo:** individuare componenti o idee riutilizzabili per definire un nuovo progetto autonomo, che potrà combinare servizi cloud e modelli locali, mantenendo trasparenza su costi, API key e trattamento dei dati.

## 1. Sorgenti e fotografia dei repository

### Robottino Adult
- Repository: https://github.com/vittory7601-del/robottino-adult
- Branch esaminato: `main`
- Commit letto: [c26737e](https://github.com/vittory7601-del/robottino-adult/commit/c26737efc02d99841e84e5bfdc3b6da458ac0d0a)
- Stack dichiarato nel `package.json`: React 19, TypeScript, Vite 6.
- Il codice letto mostra un'app web/PWA, avatar 3D nelle schede HTML incorporate, ponte controllato React ↔ avatar tramite `AvatarFrame.tsx`, comandi tipizzati e interprete locale in `assistant/intents.ts`.
- Il README di `main` riporta uno stato al 17 dicembre e afferma che `main` è ancora alla Fase 1; tuttavia il codice presente in `main` importa anche moduli per memoria, organizzatore, benessere e fotocamera. Sono inoltre presenti numerose PR aperte (tra cui #10–#24). **La descrizione dello stato nel README non è quindi sufficiente per stabilire da sola quale sia la versione di riferimento approvata.** Questo audit usa il codice effettivamente letto in `main` e segnala la discrepanza, senza assumere che tutte le PR siano integrate o approvate.

File consultati:
- [README.md](https://github.com/vittory7601-del/robottino-adult/blob/main/README.md)
- [package.json](https://github.com/vittory7601-del/robottino-adult/blob/main/package.json)
- [AvatarFrame.tsx](https://github.com/vittory7601-del/robottino-adult/blob/main/app/src/avatar/AvatarFrame.tsx)
- [App.tsx](https://github.com/vittory7601-del/robottino-adult/blob/main/app/src/App.tsx)
- [intents.ts](https://github.com/vittory7601-del/robottino-adult/blob/main/app/src/assistant/intents.ts)
- [speech.ts](https://github.com/vittory7601-del/robottino-adult/blob/main/app/src/assistant/speech.ts)

### Orbit
- Repository: https://github.com/dinosaurmike/Orbit
- Branch esaminato: `main`
- Commit letto: [3257d94](https://github.com/dinosaurmike/Orbit/commit/3257d94b535499dfa7f15b1c426fa12ab416b4f1)
- Stack: app Android nativa in Kotlin e Jetpack Compose; camera, ML Kit/MediaPipe, Vosk e ONNX Runtime; collegamento opzionale BLE a una scheda ESP32 per il movimento della testa.
- Licenza dichiarata: MIT. Prima di copiare file o asset, conservare gli avvisi di copyright e la licenza.
- Il progetto completo usa Gemini Live per la conversazione: richiede una propria API key e invia a Google audio e contesto durante le conversazioni. Questo punto è incompatibile con i vincoli attuali di Robottino Adult.

File consultati:
- [README.md](https://github.com/dinosaurmike/Orbit/blob/main/README.md)
- [LICENSE](https://github.com/dinosaurmike/Orbit/blob/main/LICENSE)
- [Privacy](https://github.com/dinosaurmike/Orbit/blob/main/docs/PRIVACY.md)
- [Neck protocol](https://github.com/dinosaurmike/Orbit/blob/main/docs/NECK_PROTOCOL.md)
- [Expressions.kt](https://github.com/dinosaurmike/Orbit/blob/main/app/src/main/java/com/example/companion2/Expressions.kt)
- [Face.kt](https://github.com/dinosaurmike/Orbit/blob/main/app/src/main/java/com/example/companion2/Face.kt)
- [EyeDrawing.kt](https://github.com/dinosaurmike/Orbit/blob/main/app/src/main/java/com/example/companion2/EyeDrawing.kt)
- [WakeWord.kt](https://github.com/dinosaurmike/Orbit/blob/main/app/src/main/java/com/example/companion2/WakeWord.kt)
- [People.kt](https://github.com/dinosaurmike/Orbit/blob/main/app/src/main/java/com/example/companion2/People.kt)
- [Neck.kt](https://github.com/dinosaurmike/Orbit/blob/main/app/src/main/java/com/example/companion2/Neck.kt)
- [AndroidManifest.xml](https://github.com/dinosaurmike/Orbit/blob/main/app/src/main/AndroidManifest.xml)
- [app/build.gradle.kts](https://github.com/dinosaurmike/Orbit/blob/main/app/build.gradle.kts)

## 2. Differenza architetturale fondamentale

| Area | Robottino Adult | Orbit | Esito |
|---|---|---|---|
| Piattaforma | Web app/PWA React + TypeScript | App Android Kotlin | Non sono moduli intercambiabili direttamente |
| Personaggio | Avatar 3D a figura intera | Occhi 2D disegnati su Canvas | Mantenere il 3D di Robottino |
| Animazioni | Movimenti del corpo e pose 3D | Espressioni degli occhi, piccoli movimenti e cue per la testa | Possibile ispirazione comportamentale, non copia del renderer |
| Comandi | Intenti locali e valori tipizzati inviati al bridge | Eventi/azioni interni all'app Android | Il modello a eventi è compatibile come concetto |
| Voce | API vocali del browser; riconoscimento su azione esplicita | Wake word locale + Gemini Live per dialogo | Non integrare Gemini; wake word da valutare separatamente |
| Memoria | Dati locali e controllabili dall'utente | Memoria locale, ma parte del contesto viene inviata a Gemini | Non importare il flusso cloud |
| Camera | Pannello con attivazione esplicita; analisi locale dichiarata | Face tracking continuo durante l'uso e altre funzioni camera | Attenzione a consenso, permessi e uso continuo |
| Testa fisica | Nessun collegamento BLE documentato nel codice letto | Protocollo BLE per ESP32 pan/tilt | Candidato tecnico più interessante, ma richiede un ponte hardware |
| Riconoscimento persone | Non risulta nel codice consultato | Embedding facciali locali MediaPipe | Non prioritario; elevata cautela privacy |

## 3. Valutazione dei componenti Orbit

Legenda: **Valore** indica l'interesse potenziale per Robottino; **portabilità** indica quanto sia realistico riusare il componente nel progetto web attuale. Le valutazioni sono preliminari, non risultati di test.

### A. Protocollo testa BLE / ESP32
**Valore potenziale: alto. Portabilità diretta: bassa-media. Priorità di studio: 1.**

Orbit separa l'app dal corpo fisico: il telefono invia brevi comandi BLE a una periferica. Il protocollo documentato usa un servizio BLE dedicato e comandi testuali come `M <pan> <tilt>`, `C` e `X`. La testa di riferimento usa due servi pan/tilt; il firmware applica limiti e smussamento del movimento.

Per Robottino sarebbe utile per far orientare una testa o un supporto fisico mentre l'avatar 3D continua a essere il volto/personaggio sullo schermo.

**Limiti e verifiche necessarie**
- Robottino Adult è una PWA: non si può presumere che il browser supporti BLE su ogni telefono o browser.
- Il codice Kotlin di Orbit non è riutilizzabile direttamente in TypeScript.
- Occorre scegliere dove risiede il collegamento BLE: browser compatibile, piccola app Android companion oppure un bridge locale controllato.
- Servono limiti meccanici, arresto sicuro, comportamento in caso di disconnessione e calibrazione; non inviare mai angoli senza limiti lato firmware.
- Il kit ESP32/servi comporta un costo hardware: non acquistare nulla in questa fase.

**Decisione:** conservare il protocollo come riferimento; nessuna integrazione né acquisto finché non è chiarito l'hardware effettivamente disponibile.

### B. Modello di pose ed espressioni
**Valore potenziale: medio-alto. Portabilità del codice: bassa. Priorità di studio: 2.**

In `Expressions.kt`, Orbit separa la posa semantica dal disegno degli occhi. Una posa può includere sguardo, inclinazione, sorriso, occhiolino, oscillazioni e contributi alla testa. Le animazioni sono funzioni del progresso temporale e possono essere composte.

Robottino Adult possiede già un sistema di movimenti ed espressioni tipizzati (`Motion`, `Expression`) e un bridge controllato in `AvatarFrame.tsx`. Quindi non serve importare il motore Kotlin: conviene studiare il modo in cui Orbit coordina occhi, emozione e testa, e tradurre solo le idee utili nel sistema 3D esistente.

**Decisione:** riutilizzare eventualmente i concetti (non il file Kotlin), soprattutto per coordinare sguardo, inclinazione della testa e intenzione. Prima occorre verificare le animazioni 3D già presenti e non introdurre movimenti delle braccia rigidi o innaturali.

### C. Occhi ed espressività grafica
**Valore potenziale: medio. Portabilità diretta: molto bassa. Priorità: 3.**

Orbit disegna due occhi luminosi 2D con anelli, bagliore, scie, variazioni di apertura e sguardo. È un sistema specifico per un personaggio fatto di occhi; Robottino Adult ha già un corpo/avatar 3D.

**Decisione:** non sostituire il volto o il personaggio. Si possono prendere spunti per tempi di blink, direzione dello sguardo e leggibilità delle emozioni, solo se migliorano l'avatar 3D.

### D. Wake word offline
**Valore potenziale: medio-alto. Portabilità diretta: bassa. Priorità: 4.**

Orbit offre due strade: un piccolo modello ONNX addestrato per il proprio nome e Vosk come riconoscitore offline generico. Il codice di Vosk scarica al primo uso un modello inglese di circa 40 MB da alphacephei.com; il modello non è quindi già disponibile offline al primo avvio. Il README descrive la wake word come locale, ma il download iniziale richiede rete.

Robottino Adult oggi usa la voce del browser con attivazione esplicita; il riconoscimento vocale del browser può dipendere dal servizio del browser/sistema e non è garantito offline. Un ascolto continuo richiederebbe una decisione nuova su microfono sempre attivo, indicatore visibile, batteria, arresto e consenso.

**Decisione:** non copiare il modulo Orbit. In futuro valutare un prototipo separato di wake word italiano, realmente offline dopo l'installazione, senza API key e senza trascrivere conversazioni in cloud. Nessun ascolto continuo nella app principale senza una scelta esplicita di Betty.

### E. Face tracking e direzione dello sguardo
**Valore potenziale: medio. Portabilità diretta: bassa-media. Priorità: 5.**

Orbit usa la camera e ML Kit per localizzare un volto sul dispositivo e ricavare una direzione; la testa può seguire la persona con movimenti smussati. Questa funzione potrebbe dare a un corpo fisico un comportamento più naturale.

Robottino Adult ha una fotocamera con attivazione esplicita e analisi locale, ma non va trasformata automaticamente in sorveglianza continua. Il tracking deve essere opt-in, segnalato chiaramente e disattivabile in ogni momento. La parte Android/ML Kit non si trasferisce direttamente nella PWA.

**Decisione:** interessante solo come prototipo Android isolato o come componente di un eventuale companion, con consenso esplicito e senza salvare immagini.

### F. Riconoscimento delle persone
**Valore potenziale: basso per la prima integrazione. Portabilità: bassa. Rischio privacy: alto.**

Orbit usa MediaPipe per creare vettori numerici dal volto, conservarli localmente e confrontarli. Il progetto dichiara di non conservare le foto per questa funzione, ma i vettori restano dati biometrici/identificativi e il modello viene scaricato al primo uso.

**Decisione:** non integrare ora. Non è necessario per dare un corpo a Robottino e introduce complessità e responsabilità privacy sproporzionate.

### G. Gemini Live e servizi online
**Valore tecnico per la conversazione: alto; compatibilità con i vincoli Robottino: nulla.**

Orbit richiede una API key Gemini. La documentazione privacy spiega che durante le conversazioni l'audio e parte del contesto personale vengono inviati a Google. Anche se esiste un livello gratuito, rimane un servizio online con chiave e trattamento esterno dei dati.

**Decisione aggiornata:** Gemini Live e le API cloud sono ammessi in Robottino Lab. Orbit dimostra una possibile integrazione conversazionale cloud, ma il nuovo progetto dovrà gestire API key in modo sicuro, mostrare costi e quote, chiedere consenso prima dell'invio di audio o contesto e offrire una modalità alternativa quando il servizio non è disponibile. Non trasferire credenziali nel client pubblico o nel repository.

### H. Orbit Desk
**Valore potenziale: basso per l'obiettivo attuale.**

È un servizio desktop opzionale che invia al telefono immagini dello schermo sulla rete locale e notizie dagli agenti. Non è necessario per il primo obiettivo (avatar, voce e possibile testa fisica); introduce un altro processo e un canale di trasferimento immagini.

**Decisione:** rimandato, non integrare nella prima fase.

## 4. Cosa conviene fare davvero

Ordine consigliato, senza modificare Robottino Adult:

1. **Mappare il ponte di animazione esistente**: capire quali eventi del bridge 3D possono rappresentare emozione, sguardo e inclinazione della testa. È il punto di partenza più sicuro perché Robottino possiede già un sistema di comandi.
2. **Studiare il protocollo BLE** e disegnare un'interfaccia astratta `HeadController` indipendente dall'hardware. Non scrivere ancora codice nell'app principale.
3. **Prototipo hardware separato**, soltanto se esiste già una scheda/servo disponibile: inviare comandi di test con limiti rigidi e pulsante di stop.
4. **Studio wake word offline italiano** come progetto distinto, senza usare il modello inglese di Vosk come se fosse pronto per l'italiano.
5. Solo dopo prove e confronto dei risultati decidere se proporre una PR per Robottino Adult.

## 5. Decisione provvisoria

| Componente Orbit | Decisione |
|---|---|
| Protocollo BLE testa | **Studiare e conservare come riferimento** |
| Idee di pose/espressioni | **Adattare solo concetti**, non copiare il motore Kotlin |
| Tempi e direzione degli occhi | **Prendere spunti**, mantenendo il personaggio 3D |
| Wake word | **Ricerca separata**, priorità successiva |
| Face tracking | **Possibile prototipo opt-in**, non continuo per default |
| Riconoscimento persone | **Non integrare ora** |
| Gemini Live / API key / invio cloud | **Ammesso nel nuovo progetto, con controllo costi e privacy** |
| Orbit Desk | **Rimandato** |

## 6. Limiti di questo audit

- È una lettura statica di file e documentazione dei due repository, non un audit completo di tutte le dipendenze.
- Non sono stati eseguiti build, test automatici, installazioni, misure di RAM/batteria o prove con la camera.
- Non è stato collegato alcun ESP32 o servo.
- Non è stato copiato codice dal repository Orbit.
- La discrepanza tra README di Robottino Adult e contenuto/PR di GitHub va risolta scegliendo quale branch rappresenta la base approvata prima di qualsiasi proposta d'integrazione.

## 7. Fonti principali

- Orbit README e architettura: https://github.com/dinosaurmike/Orbit
- Orbit privacy: https://github.com/dinosaurmike/Orbit/blob/main/docs/PRIVACY.md
- Orbit protocollo testa: https://github.com/dinosaurmike/Orbit/blob/main/docs/NECK_PROTOCOL.md
- Orbit licenza MIT: https://github.com/dinosaurmike/Orbit/blob/main/LICENSE
- Robottino Adult README: https://github.com/vittory7601-del/robottino-adult/blob/main/README.md
- Robottino Adult bridge avatar: https://github.com/vittory7601-del/robottino-adult/blob/main/app/src/avatar/AvatarFrame.tsx
- Robottino Adult intenti: https://github.com/vittory7601-del/robottino-adult/blob/main/app/src/assistant/intents.ts

---
**Stato:** primo confronto documentale completato. Prototipi e integrazioni non avviati.


## 8. Correzione della direzione del progetto: Robottino Lab autonomo

La direzione iniziale descritta nella prima versione di questo audit è stata superata da una decisione successiva di Betty.

**Robottino Lab non è un semplice laboratorio per trasferire componenti in Robottino Adult. È un nuovo progetto autonomo**, con architettura e roadmap proprie. Robottino Adult e Orbit sono due fonti da cui valutare e selezionare idee o componenti, non il perimetro del nuovo prodotto.

### Nuovi requisiti ammessi
- Gemini, incluse le API e le funzioni multimodali/vocali, sono ammessi.
- Sono ammessi altri servizi e API cloud, anche a pagamento.
- Sono ammessi modelli locali e soluzioni ibride cloud + locale.
- Ogni provider va valutato per qualità, latenza, disponibilità, quote, prezzo, fatturazione e condizioni d'uso.
- Prima di inviare audio, immagini o dati personali a un servizio cloud, l'interfaccia deve spiegare cosa viene inviato e consentire di scegliere/disattivare tale funzione.
- Le API key non devono essere inserite nel codice client pubblico né committate nel repository. La gestione delle credenziali dovrà essere progettata in base alla piattaforma scelta.
- Il progetto dovrà prevedere un comportamento degradato o alternativo quando Internet o il provider cloud non sono disponibili.

### Impatto sul confronto con Orbit
Gemini Live non è più escluso per principio. È un candidato da valutare come possibile motore conversazionale cloud, confrontandolo con alternative e con un eventuale motore locale. La scelta non è ancora stata fatta e nessuna API è stata attivata.

### Prossimo lavoro di ricerca
1. Definire le funzioni del nuovo assistente e i dispositivi su cui dovrà funzionare.
2. Confrontare Gemini Live/API Gemini con alternative cloud e locali, inclusi prezzi e limiti aggiornati.
3. Disegnare un'architettura modulare per cervello, voce, memoria, avatar e corpo fisico.
4. Valutare Orbit per il corpo fisico e Robottino Adult per i componenti 3D/memoria/interazione.
5. Presentare una proposta tecnica prima di implementare l'app.
