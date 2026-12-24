# Studio di Orbit

Questa cartella raccoglie l'analisi documentale e tecnica di Orbit.

## Riferimenti

- Repository: https://github.com/dinosaurmike/Orbit
- Licenza dichiarata: MIT (conservare gli avvisi quando si copia codice).
- Protocollo testa: https://github.com/dinosaurmike/Orbit/blob/main/docs/NECK_PROTOCOL.md
- Privacy: https://github.com/dinosaurmike/Orbit/blob/main/docs/PRIVACY.md

## Esito del primo confronto

Leggere `../CONFRONTO-ORBIT-ROBOTTINO-ADULT.md` per l'analisi completa.

Sintesi:
- La parte più interessante da studiare è il protocollo BLE per una futura testa fisica.
- Le idee di pose ed espressività possono ispirare il comportamento, ma il motore Kotlin di Orbit non è direttamente portabile nel progetto web.
- Gli occhi 2D non devono sostituire l'avatar 3D di Robottino Adult.
- Gemini Live e le API cloud sono opzioni ammesse per il nuovo progetto; prima di abilitarle occorre stimare costi, quote e dati inviati al fornitore.
- Wake word e face tracking richiedono prototipi separati, verifiche offline e controlli privacy.
- Riconoscimento persone e Orbit Desk non sono prioritari.

## Scheda di valutazione

Per ogni componente annotare: funzione, file sorgenti rilevanti, dipendenze, hardware richiesto, permessi, dati trattati, necessità di rete, costi, difficoltà di porting, test effettivamente svolti e possibile valore per Robottino Adult.

## Stato

Primo confronto documentale completato il 24 dicembre 2026. Nessun test hardware o build eseguiti; nessun codice Orbit copiato. Orbit è una fonte di riferimento per il nuovo progetto autonomo Robottino Lab.