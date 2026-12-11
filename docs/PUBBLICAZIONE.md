# Mettere l'app online (Netlify, gratuito)

Netlify gratuito consente l'uso commerciale (Vercel gratuito no). Da fare una volta: dopo, ogni `git push` su
`main` aggiorna l'app da sola.

## 1. Collega il repository

1. Vai su https://app.netlify.com ed entra con lo stesso account del sito GPL.
2. **Add new project → Import an existing project → GitHub**.
3. Se `campagna-carburante` non compare (è privato): **Configure the Netlify app on GitHub** → dai accesso anche a
   `campagna-carburante` → torna su Netlify.
4. Scegli `campagna-carburante`. Le impostazioni di build le legge da `netlify.toml`: non cambiare nulla.
5. **Project name:** `campagna-carburante` (indirizzo `https://campagna-carburante.netlify.app`; se è occupato,
   ad esempio `campagna-carburante-taz`).

## 2. Variabili d'ambiente

Nella stessa pagina, **Add environment variables** (oppure dopo: Project configuration → Environment variables):

| Key | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | come in `.env.local` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | come in `.env.local` (inizia con `sb_publishable_`) |

`SUPABASE_SECRET_KEY` (dalla Fase 4): serve al pannello del titolare per creare i profili dei dipendenti e
reimpostarne la password. Va inserita con la spunta **Contains secret values**; non finisce mai nel browser
(lo controllano un test e `npm run verifica-bundle`). L'app la usa solo per creare account e cambiare password,
e solo dopo aver verificato che chi lo chiede è il titolare.

Premi **Deploy**: la prima build richiede 2–4 minuti.

## 3. Impostazioni consigliate

- **Project configuration → Build & deploy → Continuous deployment → Deploy Previews: Off** (consumano crediti e
  qui non servono).
- Le funzioni di Netlify gratuite girano in Ohio, come il database Supabase di questo progetto: i viaggi tra server
  e database sono brevi.
- Se cambi una variabile d'ambiente: **Deploys → Trigger deploy → Deploy project** (valgono dalla build successiva).

## 4. Prova dal telefono

1. Apri l'indirizzo, accedi, scrivi una targa, salva dei litri.
2. Menu del browser → **Aggiungi a schermata Home**: icona verde e schermo intero.
3. `https://<sito>.netlify.app/salute` deve rispondere `ok`. La funzione `tieni-caldo` lo chiama ogni 5 minuti
   nell'orario di lavoro, così il primo dipendente della mattina non aspetta l'avvio del server.

## Note

- **Netlify** usa crediti mensili: pochi dipendenti consumano poco; ogni pubblicazione ne consuma un po', meglio
  raggruppare le modifiche.
- **Supabase gratuito** mette in pausa i progetti dopo una settimana senza accessi: con l'uso quotidiano non succede.
