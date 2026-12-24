# Robottino Lab

**Robottino Lab è un nuovo progetto autonomo.** Non è soltanto un laboratorio di componenti da trasferire in Robottino Adult: avrà una propria architettura, un proprio assistente, un proprio avatar e un proprio percorso di sviluppo.

## Visione

Realizzare un assistente personale con un corpo digitale e, se possibile, fisico: conversazione naturale, voce, memoria, personalità, percezione dell'ambiente e capacità di agire con autorizzazioni configurabili.

Il progetto potrà combinare:
- modelli AI cloud, inclusi Gemini e relative API;
- modelli AI locali, quando utili per privacy, continuità o riduzione dei costi;
- servizi vocali e multimodali locali o cloud;
- avatar 3D e animazioni;
- componenti hardware, sensori e movimento fisico ispirati anche a Orbit;
- componenti e idee selezionate da Robottino Adult, senza dipendere dalla sua architettura.

## Principi di progettazione

1. **Autonomia progettuale:** Robottino Lab non è una modifica di Robottino Adult e non deve limitarne lo sviluppo.
2. **Architettura ibrida:** locale e cloud sono entrambi ammessi. Ogni servizio va valutato per qualità, latenza, privacy, affidabilità e costo.
3. **Gemini e API cloud ammessi:** si possono integrare API key e servizi a pagamento, ma costi, quote, condizioni e modalità di fatturazione devono essere espliciti prima dell'attivazione.
4. **Controllo dei dati:** indicare chiaramente quali dati escono dal dispositivo, verso quale fornitore e per quale funzione. Prevedere consenso e impostazioni per disattivare i servizi cloud.
5. **Memoria trasparente:** distinguere memoria locale, dati inviati al cloud e cronologia del fornitore; l'utente deve poter consultare e gestire i dati conservati localmente.
6. **Autonomia controllata:** le azioni con effetti esterni o sensibili richiedono autorizzazioni coerenti con il livello di autonomia scelto.
7. **Corpo e identità:** mantenere libertà di scelta tra avatar 3D, dispositivo fisico o configurazione ibrida. Orbit è un riferimento, non un vincolo.
8. **Sviluppo verificabile:** non dichiarare test, build o verifiche hardware se non sono stati realmente eseguiti.
9. **Sicurezza del codice:** usare branch e pull request; non cancellare o sovrascrivere lavoro esistente.
10. **Separazione dei repository:** nessuna modifica o fusione in Robottino Adult senza autorizzazione esplicita di Betty.

## Aree di lavoro

- `research/orbit/`: studio di Orbit e dei suoi componenti.
- `research/ai-cloud-local/`: confronto tra Gemini, API cloud e modelli locali.
- `prototypes/`: esperimenti isolati.
- `integration-notes/`: valutazioni di componenti e possibili riusi.
- `decisions/`: decisioni architetturali e motivazioni.

## Ruolo dei progetti di riferimento

- **Orbit:** riferimento per corpo fisico, occhi, espressioni, wake word, tracking e collegamento BLE/ESP32.
- **Robottino Adult:** riferimento per avatar 3D, interazione, memoria e componenti già sviluppati.
- **Robottino Lab:** progetto nuovo, libero di scegliere stack, servizi, hardware e architettura.

## Metodo

1. Definire le funzioni desiderate e i requisiti.
2. Confrontare alternative locali e cloud, indicando costi e trattamento dei dati.
3. Scegliere una prima architettura minima.
4. Costruire prototipi indipendenti e verificabili.
5. Testare su dispositivi reali prima di dichiarare una funzione pronta.
6. Integrare solo ciò che supera le verifiche.

**Stato:** repository inizializzato; visione aggiornata. Analisi e prototipi sono in corso di pianificazione.
