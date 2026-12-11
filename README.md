# Campagna Carburante

Registro della promozione sui distributori di benzina e gasolio di Taz Petroli S.r.l.:
**5 € ogni 600 litri**, tessera per targa e per punto vendita. Il dipendente scrive la targa e i litri;
il titolare crea punti vendita e profili e controlla tutti i movimenti.

Progetto separato dalla Campagna GPL (altro repository, altro database): ne riprende il codice collaudato.

**Stack (piani gratuiti):** Next.js 16 + TypeScript · Supabase (Ohio, us-east-2) · Tailwind CSS · Netlify.

## Stato dei lavori

Piano completo: [`docs/PIANO.md`](docs/PIANO.md). Decisioni e perché: [`docs/DIARIO.md`](docs/DIARIO.md).

- [x] **Fase 0 · Preparazione:** struttura copiata dal GPL e ripulita, controlli automatici, protezione delle chiavi
- [x] **Fase 1 · Database:** punti vendita, accessi, tessere, rifornimenti, premi, regole RLS (65 test)
- [x] **Fase 2 · Accesso:** nome utente e password, scelta del punto vendita, uscita per inattività, cambio password
- [x] **Fase 3 · Schermata del dipendente:** targa → litri → Salva, premio con conferma, ultimi movimenti. Pubblicazione: [`docs/PUBBLICAZIONE.md`](docs/PUBBLICAZIONE.md)
- [x] **Fase 4 · Pannello del titolare:** riepilogo per punto vendita, movimenti con filtri, clienti, punti vendita, personale (crea, assegna, disattiva, nuova password), annullamenti, registro, export per Excel
- [ ] **Fase 5 · Collaudo e lancio:** pronti backup con controllo, ripristino (testato), guida al collaudo, bozza di informativa. Restano le prove sul campo: [`docs/COLLAUDO.md`](docs/COLLAUDO.md)

## Comandi

| Comando | Cosa fa |
|---|---|
| `npm run dev` | Avvia l'app in locale |
| `npm test` | Test unitari |
| `npm run test:db` | Test del database (serve PostgreSQL 16, vedi sotto) |
| `npm run lint` · `npm run typecheck` | Controllo del codice |
| `npm run build` · `npm run verifica-bundle` | Compila e verifica che nessuna chiave segreta finisca nel browser |
| `npm run crea-utente -- --nome-utente mario.rossi --nome "Mario Rossi" --ruolo dipendente --punto-vendita "Roma"` | Crea un account (stampa la password provvisoria); il punto vendita si crea se non esiste |
| `npm run backup` | Copia di sicurezza di tutti i dati, controllata subito (cartella `backup/`, esclusa da GitHub) |
| `npm run ripristina -- backup/<cartella>` | Prepara il ripristino su un progetto Supabase nuovo |
| `npm run controlla-database` | Controlla che su Supabase sia applicata la migrazione (usa `.env.local`) |

I test del database creano un database temporaneo su un PostgreSQL 16 locale (`DATABASE_URL`, predefinito
`postgres://postgres@localhost:5432/postgres`) e simulano le parti di Supabase che servono
(`tests/db/shim-supabase.sql`). Su GitHub girano da soli a ogni modifica.

## Prima volta sul computer

```bash
npm install
git config core.hooksPath .githooks
```

La seconda riga attiva il controllo che blocca i commit con chiavi dentro. Le chiavi: [`configurazione/LEGGIMI.md`](configurazione/LEGGIMI.md).

## Database

Le migrazioni sono in `supabase/migrations/` e si eseguono **una volta**, in ordine, nell'SQL Editor di Supabase.
Una migrazione già eseguita non si modifica mai: ogni cambiamento è una migrazione nuova.
