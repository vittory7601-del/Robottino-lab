# Prototipo maschera ed espressioni di Robottino

## Obiettivo

Riprodurre in Robottino Lab la maschera riconoscibile di Robottino Adult e rendere le espressioni facciali controllabili in modo indipendente. Il prototipo deve essere isolato: nessuna modifica al repository Robottino Adult.

## Fonte analizzata

Repository sorgente: `vittory7601-del/robottino-adult`

- `app/src/avatar/AvatarFrame.tsx`: bridge React verso le schede avatar; espone già `sendExpression()` con i valori `felice`, `calmo`, `sorpreso`, `triste`, `ascolta`, `parla`.
- `app/src/avatar/scheda-personalizzazione-v23.html`: contiene la geometria Three.js e la logica della maschera.
- La maschera “Con viso” comprende occhi, sopracciglia, nasino e bocca luminosa.
- La scheda include anche la variante “Dolce”, con occhi grandi, iride, capelli, guance e bocca personalizzabile.
- Il volto usa transizioni morbide verso i parametri dell'espressione, non cambi istantanei.

Questa analisi è statica: non è stata eseguita una build né una prova visiva su dispositivo.

## Espressioni già definite nella sorgente

| Stato | Occhi | Sopracciglia | Bocca |
|---|---|---|---|
| `felice` | arco sorridente | leggermente sollevate | sorriso |
| `calmo` | più bassi e tondi | rilassate | sorriso piccolo |
| `sorpreso` | molto aperti | sollevate | forma “O” |
| `triste` | inclinati verso il basso | inclinate | sorriso rovesciato |
| `ascolta` | aperti e attenti | leggermente sollevate | sorriso piccolo |
| `parla` | aperti | neutre | bocca aperta |

I sei stati sono il punto di partenza, non il limite finale.

## Struttura prevista del prototipo

1. **Identità della maschera** — mantenere proporzioni, distanze, materiali luminosi e silhouette del volto originale.
2. **Canali indipendenti** — occhi, pupille/direzione dello sguardo, sopracciglia, bocca e palpebre devono poter essere animati separatamente.
3. **Composizione** — un'espressione è una combinazione di parametri; deve essere possibile comporre uno sguardo laterale con un sorriso, oppure occhi curiosi con bocca neutra.
4. **Transizioni** — interpolazione morbida con durata configurabile, evitando scatti e sovrapposizioni incoerenti.
5. **Animazioni automatiche** — battito delle palpebre indipendente dall'espressione; durante “parla” la bocca deve poter variare senza cambiare l'emozione degli occhi.
6. **Accessibilità ai comandi** — API del prototipo con comandi nominati e valori convalidati; nessuna dipendenza dal bridge o dallo stack di Robottino Adult.

## Prima sequenza di lavoro

- [ ] Ricostruire la maschera “Con viso” come scena autonoma e verificare la somiglianza con la sorgente.
- [ ] Aggiungere controlli manuali per le sei espressioni già esistenti.
- [ ] Separare i parametri di occhi, sopracciglia e bocca.
- [ ] Aggiungere occhiolino, ammiccamento, curiosità, dubbio e sonno come combinazioni nuove.
- [ ] Verificare che ogni espressione torni correttamente allo stato neutro e che le transizioni siano interrompibili.
- [ ] Provare il prototipo su desktop e telefono; registrare esito e limiti.

## Criteri di accettazione

- La maschera conserva l'identità visiva di Robottino Adult.
- Le sei espressioni originali sono riconoscibili e non alterano la geometria del volto.
- Gli occhi possono muoversi senza forzare la bocca e viceversa.
- Il battito delle palpebre non interrompe né resetta l'espressione.
- Nessun codice viene trasferito o modificato nel repository Robottino Adult senza autorizzazione esplicita.

## Stato

Ricognizione della sorgente completata a livello statico. In questo commit viene registrata la specifica del prototipo; la scena Three.js autonoma e i controlli interattivi non sono ancora implementati.
