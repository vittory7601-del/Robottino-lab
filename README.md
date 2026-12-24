# Robottino Lab

Laboratorio indipendente per studiare, valutare e prototipare componenti open source da integrare eventualmente in Robottino Adult.

## Obiettivo

Esaminare progetti esterni, in particolare Orbit, e sperimentare singoli componenti senza compromettere il progetto Robottino Adult.

Il laboratorio serve a capire, con prove piccole e verificabili:
- cosa fa ogni componente;
- quali requisiti hardware e software richiede;
- quanto è difficile adattarlo;
- se funziona offline e quali dati tratta;
- se comporta costi, servizi esterni o API;
- se aggiunge qualcosa che Robottino Adult non possiede già.

## Regole inderogabili

1. Robottino Lab resta separato da Robottino Adult.
2. Nessun servizio a pagamento, API key o costo ricorrente.
3. Priorità a soluzioni locali/offline e alla tutela dei dati.
4. Non copiare interi progetti alla cieca: valutare e provare un componente alla volta.
5. Non sostituire l'avatar 3D di Robottino Adult con interfacce 2D senza una decisione esplicita.
6. Non modificare direttamente il branch main per il lavoro ordinario: usare branch e, quando opportuno, pull request.
7. Nessuna modifica o fusione in Robottino Adult senza autorizzazione esplicita di Betty.
8. Non cancellare o sovrascrivere lavoro esistente.
9. Non dichiarare test, build o verifiche hardware se non sono stati realmente eseguiti.

## Aree di lavoro

- research/orbit/: analisi del progetto Orbit e dei suoi componenti.
- prototypes/: esperimenti isolati e dimostrazioni tecniche.
- integration-notes/: note su compatibilità e possibili integrazioni.
- decisions/: decisioni approvate e motivazioni.

Le cartelle verranno create nel branch di lavoro iniziale.

## Primo ambito di studio: Orbit

Valutare separatamente:
- espressività del volto e animazioni degli occhi;
- direzione dello sguardo;
- movimento della testa e relativo hardware;
- wake word e attivazione vocale offline;
- riconoscimento delle persone;
- comportamenti autonomi e relativi permessi.

Per ogni elemento documentare funzione, dipendenze, difficoltà, costi, privacy, funzionamento offline e utilità rispetto alle funzioni già presenti in Robottino Adult.

## Metodo

1. Analizzare il codice e la documentazione disponibili.
2. Scrivere una scheda tecnica con limiti e dipendenze.
3. Realizzare un prototipo isolato, se utile.
4. Verificare concretamente ciò che è possibile testare.
5. Proporre un'integrazione solo quando esiste una motivazione tecnica chiara.
6. Richiedere autorizzazione prima di trasferire modifiche in Robottino Adult.

---

**Stato:** laboratorio creato; analisi e prototipi non ancora avviati.