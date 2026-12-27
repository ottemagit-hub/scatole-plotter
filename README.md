# Scatole in cartone – file di taglio FEFCO e nesting per plotter

Web app statica (nessuna dipendenza, nessuna build obbligatoria): apri `index.html` oppure il file singolo `dist/scatole-plotter.html` nel browser.

## Modelli FEFCO disponibili
- **Serie 02 (americane e astucci):** `0200` (aperta), `0201` (standard), `0202` (parzialmente sovrapposta), `0203` (FOL sovrapposta), `0204` (tutte le alette a metà), `0211` (astuccio chiusura a incastro sopra/sotto), `0215` (astuccio coperchio a incastro + fondo a coda di rondine 1-2-3).
- **Serie 03 / 05:** `0330` (fondo + coperchio separato), `0501` (manicotto / fascia scorrevole).
- **Serie 04 (fustellate e vassoi):** `0401` (cartella a croce per oggetti piatti), `0422` (vassoio con coperchio incernierato), `0427` (scatola a libro / e-commerce automontante senza colla), `0458` (vassoio aperto con linguette), `0473` (Twist-Wrap modulare per libri con snodo a 45° tratteggiato, cordonature spessore variabili e chiusura a biadesivo).
- **Serie 07:** `0711` (scatola a fondo automatico crash-lock).
- **Serie 09 (interni):** `0901` (falda separatrice piana), `0933` (divisori ad alveare incrociati $N \times M$ celle).

## Funzioni principali
- **Singola scatola:** ordine misure standard FEFCO `L × P × H`, scelta spessore cartone, compensazione cordonature e quote a video.
- **Nesting su lastra:** combina una o più scatole salvate (con quantità distinte o calcolo automatico «Max 1 lastra») inserendo le dimensioni della lastra di cartone, margine bordo, distanza tra tagli e rotazione opzionale a 90°; calcola numero di lastre, resa % e sfrido %.
- **Esportazione 1:1 per Elitron:** **PDF** vettoriale in scala 1:1 (multi-pagina per più lastre, rosso = taglio, blu continuo = cordonatura) e **DXF** con layer `TAGLIO`, `CORDONATURA` e `LASTRA`, con scelta cartella nativa (*Salva con nome* o cartella fissa).

## File unico
`dist/scatole-plotter.html` è l'app in un solo file (generato con `python3 build.py`): scaricalo e aprilo con doppio clic nel browser.
