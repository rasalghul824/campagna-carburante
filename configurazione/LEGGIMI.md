# Dove mettere le chiavi

Le chiavi di Supabase vanno in **un solo file**: `.env.local`, nella cartella principale del progetto, accanto a
`package.json`. Non vanno mai su GitHub né in chat.

1. In VS Code: tasto destro su `.env.example` → *Copy*, poi *Paste*, e rinomina la copia in `.env.local`.
   (Esplora file di Windows a volte aggiunge `.txt` senza dirlo: meglio VS Code.)
2. Scrivi ogni chiave dopo l'uguale, senza spazi e senza virgolette.

| Riga | Dove la trovi | Va anche su Netlify? |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → pulsante **Connect** | Sì |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase → Project Settings → API Keys | Sì |
| `SUPABASE_SECRET_KEY` | Supabase → Project Settings → API Keys (*secret*) | Sì, dalla Fase 4 (serve al pannello per creare i profili) |

> ⚠️ **Non scrivere le chiavi in `.env.example`**: è il modello pubblico e finisce su GitHub.
