# Campagna Carburante · Piano di lavoro

Registro della promozione sui distributori di benzina e gasolio di Taz Petroli S.r.l.
Progetto **separato** dalla Campagna GPL: altro repository, altro database, altro sito.
Dal GPL si **copia** il codice già collaudato; il progetto GPL non si tocca mai.

## 1. Regole decise (11/12/2026)

| Tema | Decisione |
|---|---|
| Punti vendita | Il titolare ne crea quanti vuole; ogni dipendente vede solo quelli a cui è assegnato |
| Tessera | **Una per targa per punto vendita**: la stessa targa in due distributori = due tessere separate, i litri non si sommano |
| Promozione | **5 € ogni 600 litri**. Raggiunta la soglia il cliente può riscuotere subito o continuare ad accumulare; quando riscuote, il conteggio riparte |
| Tessera a vita | La tessera non si cancella dopo il premio: resta e ricomincia ad accumulare |
| Tipo carburante | Non si registra: solo litri |
| Data e ora | Le mette il database al momento del salvataggio (il dipendente non le scrive) |
| Accesso | Nome utente e password; niente verifica in due passaggi, niente foto/OCR |
| Database | Supabase gratuito, regione **Ohio (us-east-2)**, vicina ai server Netlify: app più veloce, dati negli USA (da scrivere nell'informativa) |
| Pubblicazione | Netlify gratuito (consente l'uso commerciale) |

**Riscossione (deciso 11/12):** il cliente riceve 5 € per ogni 600 litri interi raccolti e i litri avanzati
**restano** sulla tessera. Esempio: 1.300 L → riscuote 10 €, la tessera riparte da 100 L.
Il database calcola premi ed euro al momento della riscossione: il dipendente non li scrive.

## 2. Come lavora il dipendente

1. Accede (nome utente + password). Se lavora in più punti vendita sceglie quello di oggi.
2. Scrive la targa → **Avanti**.
3. **Targa già presente** in questo punto vendita: vede litri raccolti, quanto manca ai 600 L, premi maturati, ultimi
   rifornimenti → scrive i litri → **Salva**.
   **Targa nuova:** "Nuova tessera AB123CD, confermi?" → scrive i litri → **Salva** (tessera e litri insieme).
4. Se il cliente ha raggiunto i 600 L compare **"Premio da riscuotere"**: il cliente sceglie; se riscuote, il
   dipendente preme **"Premio dato"** e il conteggio riparte.

## 3. Il pannello del titolare

- **Punti vendita:** crea, rinomina, disattiva.
- **Personale:** crea profilo (nome, nome utente, password provvisoria), assegna ai punti vendita, disattiva,
  nuova password.
- **Movimenti:** tutti i rifornimenti e premi, filtri per punto vendita, dipendente, giorno, targa; totali per punto
  vendita e per giorno; export CSV per Excel.
- **Clienti:** elenco tessere per punto vendita, "solo da premiare".
- **Correzioni:** annullamento di un rifornimento o di un premio, solo titolare, con motivo (niente si cancella).
- **Registro attività:** chi ha fatto cosa e quando.

## 4. Database (prima migrazione)

| Tabella | Contenuto |
|---|---|
| `punti_vendita` | nome, indirizzo, attivo |
| `profili` | nome, nome utente, ruolo titolare/dipendente, attivo (dal GPL) |
| `accessi` | dipendente ↔ punto vendita |
| `tessere` | punto vendita, targa (unica **per punto vendita**), chi l'ha creata e quando |
| `rifornimenti` | tessera, litri (> 0 e ≤ 150), ora del database, dipendente, codice d'invio unico, annullamento |
| `premi` | tessera, litri azzerati (calcolati dal database), euro, chi e quando, annullamento |
| `registro_attivita` | solo aggiunte (dal GPL) |

- **Saldo:** litri dei rifornimenti validi − litri azzerati dai premi validi (stessa idea del GPL, migrazione 0005),
  calcolato sia in TypeScript sia in SQL, con un test che li confronta.
- **Funzione `registra_rifornimento(punto_vendita, targa, litri, codice_invio)`:** crea la tessera se manca e salva i
  litri in **un solo viaggio** verso il database. Il codice d'invio impedisce i doppioni da doppio tocco.
- **Funzione `registra_premio(tessera)`:** blocca la tessera, rifiuta il premio sotto i 600 L e i premi doppi
  (anche simultanei). Tocca i soldi → blocco nel database, non solo avviso.
- **Regole RLS:** il dipendente legge e scrive solo nei punti vendita assegnati; righe e premi non si modificano né
  si cancellano; solo il titolare annulla, con motivo.

## 5. Cosa si riprende dal progetto GPL (solo copia)

| Dal GPL | Uso qui |
|---|---|
| `supabase/migrations/…_fondamenta.sql` | profili, ruoli, registro solo-aggiunte, titolare che non può chiudersi fuori |
| `…_tessere_rifornimenti.sql`, `…_azzeramento_dopo_bonus.sql`, `…_premio_sicuro.sql` | annullamenti, blocchi anti-modifica, saldo, premio sicuro |
| `src/lib/dominio/targa.ts`, `rifornimento.ts`, `saldo.ts`, `premio.ts`, `ricerca.ts`, `csv.ts` | regole pure già testate |
| `src/lib/server/utente.ts`, `supabase.ts`, `src/lib/sessione.ts`, `app/sessione`, `controllo-inattivita.tsx` | accesso senza proxy, rinnovo token, uscita dopo 20 minuti |
| `scripts/backup.mts`, `ripristina.mts`, `verifica-bundle.mjs`, `controlla-database.mts` | backup, ripristino, controlli |
| `tests/db/shim-supabase.sql`, `.github/workflows/ci.yml`, `.githooks/pre-commit` | stesso metodo di test e protezione dei segreti |
| `netlify.toml`, `app/salute`, `netlify/functions/tieni-caldo.mts`, `next.config.ts` (CSP) | pubblicazione su Netlify |

Si toglie: Gemini e foto, fogli/righe, verifica in due passaggi, controlli sulle schede di carta.

**Novità di sicurezza:** creare profili dal pannello richiede la chiave *segreta* di Supabase sul server Netlify
(nel GPL stava solo sul PC del titolare). Protetta da codice solo-server, `verifica-bundle` e un test; usata solo da
azioni che verificano prima che sia il titolare. Senza verifica in due passaggi la password del titolare è l'unica
difesa del pannello: lunga e usata solo qui.

## 6. Le fasi

Si passa alla fase dopo solo con tutti i test verdi; per ogni fase controprova (regola indebolita → test rossi).

### Fase 0 · Preparazione
- **Tu:** crei il repository GitHub `campagna-carburante` (consigliato **privato**), il progetto Supabase in Ohio
  con registrazioni pubbliche **disattivate**, e mi colleghi la cartella (fatto).
- **Io:** struttura Next.js copiata dal GPL e ripulita, CI, hook dei segreti, `.env.example`, guida alle chiavi.
- **Test:** lint, tipi, build e CI verdi con l'app vuota.

### Fase 1 · Database
- Migrazione iniziale, funzioni `registra_rifornimento` e `registra_premio`, annullamenti, vista riepilogo.
- **Test:** dipendente fuori dal suo punto vendita → rifiutato; stessa targa in due punti vendita = due tessere;
  doppio tocco → un solo rifornimento; due telefoni con la stessa targa nuova → una sola tessera; premio sotto
  600 L o doppio → rifiutato; calcolo app = calcolo database su tessere casuali; niente modifiche né cancellazioni.

### Fase 2 · Accesso
- Login con nome utente, scelta del punto vendita (ricontrollata dal database), uscita per inattività, cambio password.
- **Test:** account disattivato o senza punti vendita non entra; punto vendita non assegnato rifiutato; redirect solo interni.

### Fase 3 · Schermata del dipendente + prima pubblicazione
- Targa → litri → Salva; premio da riscuotere; pensata per il telefono, installabile come app.
- Sito Netlify collegato al repository; prova dal telefono. Obiettivo: ogni azione in circa 1 secondo.

### Fase 4 · Pannello del titolare
- Punti vendita, personale (crea/assegna/disattiva/nuova password), movimenti con filtri e totali, clienti, export
  CSV, annullamenti, registro.
- **Test:** solo il titolare crea profili e punti vendita; la chiave segreta non arriva mai al browser; CSV corretto per Excel italiano.

### Fase 5 · Collaudo e lancio
- Backup e prova di ripristino; informativa (dati in USA); una settimana in **un solo** punto vendita, poi tutti.

## 7. Modo di lavorare

- Il codice lo scrivo e lo provo nel mio ambiente (test su PostgreSQL 16), poi lo copio in questa cartella.
- **Tu** fai commit e push da VS Code (io non posso pubblicare sul tuo GitHub) e lanci i comandi che toccano
  Supabase o Netlify veri; io leggo i risultati.
- Commit piccoli in italiano; README, piano e diario aggiornati a ogni fase. Mai chiavi nel repository o in chat.
