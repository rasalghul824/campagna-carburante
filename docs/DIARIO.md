# Diario del progetto

Decisioni prese e perché, in ordine di data.

## 11 dicembre 2026 · Fase 0

**Progetto separato dalla Campagna GPL.** Il GPL è in uso con dati veri: niente codice, database o sito in comune.
Da lì si copiano solo i pezzi collaudati (accesso, regole del database, test, pubblicazione).

**Regole decise dal titolare.** Tessera per targa **e per punto vendita** (la stessa targa in due distributori ha due
tessere). 5 € ogni 600 litri; il cliente può riscuotere o continuare ad accumulare; alla riscossione riceve 5 € per
ogni 600 litri interi e i litri avanzati restano (1.300 L → 10 €, restano 100 L). Solo litri, senza tipo di
carburante. Data e ora le mette il database. Niente foto/OCR, niente verifica in due passaggi.

**Database in Ohio.** Le funzioni di Netlify gratuite girano in Ohio: col database a Francoforte (come nel GPL) ogni
lettura costava circa 0,1 s. Con il database in Ohio quel viaggio quasi sparisce. I dati restano negli USA: va
scritto nell'informativa ai clienti.

**Fase 0 costruita.** Struttura Next.js 16 copiata dal GPL senza Gemini, foto, verifica in due passaggi e logica delle
schede; CSP più stretta (niente fotocamera); controlli automatici (lint, tipi, test, test del database su
PostgreSQL 16, build, chiavi fuori dal browser); hook che blocca i commit con chiavi; icona verde per distinguerla
dall'app GPL sul telefono dei dipendenti.

**Controprova.** Messa di proposito la chiave segreta in un componente del browser: il test sui segreti è diventato
rosso e `verifica-bundle` ha trovato la chiave nel codice compilato. Tolta, tutto di nuovo verde.

## 11 dicembre 2026 · Fase 1 · Database

**Una migrazione sola, `20261211000001_schema_iniziale.sql`.** Punti vendita, profili con nome utente, accessi
(dipendente ↔ punto vendita), tessere (unica per targa **e** punto vendita), rifornimenti, premi, registro.

**Il dipendente vede solo i suoi punti vendita.** La funzione `ha_accesso` decide: il titolare tutti, il dipendente
solo quelli assegnati e attivi. Vale per tessere, rifornimenti, premi e per la vista di riepilogo (regole RLS).
Punto vendita del rifornimento e del premio li copia il database dalla tessera: non si possono falsificare.

**Targa + litri in un passaggio.** `registra_rifornimento` crea la tessera se manca e salva i litri in un'unica
chiamata (un solo viaggio verso il database: lezione della lentezza del GPL). Ogni invio porta un codice unico:
lo stesso invio ripetuto (doppio tocco, rete caduta) restituisce il rifornimento già salvato invece di duplicarlo.
Due telefoni con la stessa targa nuova nello stesso istante creano una sola tessera.

**Premio calcolato dal database.** `registra_premio` blocca la tessera, calcola quante volte 600 litri interi ci
sono, consegna 5 € per ciascuna e toglie solo quei litri: l'avanzo resta. Sotto i 600 litri il premio è rifiutato
(tocca i soldi: blocco, non avviso); due premi simultanei: ne passa uno.

**Data e ora le decide il database** (niente date scritte a mano, quindi niente controlli su date future o vecchie).

**Registro automatico.** Creazione e modifica di punti vendita, accessi, profili e tessere finiscono nel registro
da sole (trigger), insieme a nuove tessere, premi e annullamenti.

**Stesso calcolo in app e database** (`src/lib/dominio/saldo.ts` e `calcola_riepilogo`): confrontati su 40 tessere
con rifornimenti, riscossioni e annullamenti casuali.

**Controprova.** Indebolite una alla volta cinque regole (premio sotto soglia permesso, dipendente in ogni punto
vendita, niente blocco sulla tessera, premi annullati contati, avanzo perso alla riscossione): ogni volta da 1 a 4
test rossi. Regole ripristinate: 65 test verdi.
