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
