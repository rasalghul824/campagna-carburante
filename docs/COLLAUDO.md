# Collaudo e lancio

## 1. Settimana di prova in un solo punto vendita

Obiettivo: verificare su clienti veri che l'app dia gli stessi numeri di un conteggio fatto a mano, prima di
aprirla agli altri distributori.

1. Scegli **un** punto vendita e 1–2 dipendenti. Crea i loro account dal pannello (**Personale**) e consegna di
   persona le password provvisorie; al primo accesso le cambiano da **Cambia password**.
2. Sul telefono di ogni dipendente: apri il sito → menu del browser → **Aggiungi a schermata Home**.
3. Per 10–15 clienti abituali, oltre all'app, annota su un quaderno: targa, data, litri.
4. Ogni sera (5 minuti): **Pannello → Movimenti** (punto vendita e giorno) → confronta con il quaderno.
5. A fine settimana, per ogni targa del quaderno: litri raccolti e premi in **Pannello → Clienti** devono
   coincidere con la somma fatta a mano. Ogni differenza va capita prima di aprire agli altri punti vendita.
6. Cancella le prove: i dati di prova (dipendente "Prova", punto vendita "Prova") non si cancellano ma si
   **disattivano** dal pannello; restano nel registro.

Se qualcosa è lento o dà errore: annota l'ora esatta e scrivila allo sviluppatore (si guarda quel minuto nei
registri di Netlify).

## 2. Backup

- `npm run backup` dal computer del titolare: crea `backup/AAAA-MM-GG_HHMM/` e controlla subito che dal backup si
  riottengano gli stessi saldi del database. **Almeno una volta a settimana** e a fine campagna.
- Copia la cartella `backup/` su una chiavetta o un disco esterno: contiene targhe e nomi, non va su GitHub né su
  servizi pubblici (è già esclusa da GitHub).
- **Prova di ripristino.** Il giro completo (dati → backup → database nuovo → ripristino) è verificato a ogni modifica
  dai test automatici (`tests/db/ripristino.test.ts`). La prova su un secondo progetto Supabase vero richiede un
  posto libero: il piano gratuito ammette 2 progetti attivi (oggi: GPL e Carburante). Si può fare quando uno dei due
  viene messo in pausa (mai il GPL durante la sua campagna):
  1. crea un progetto Supabase nuovo, esegui le migrazioni di `supabase/migrations/` in ordine;
  2. metti in `.env.local` URL e chiavi del progetto **nuovo** (tieni da parte quelle vere);
  3. `npm run ripristina -- backup/<cartella>`: ricrea gli account (stampa password provvisorie nuove) e scrive
     `ripristino.sql` nella cartella del backup;
  4. incolla `ripristino.sql` nell'SQL Editor del progetto nuovo → **Run**; poi `npm run controlla-database`;
  5. rimetti in `.env.local` le chiavi del progetto vero.

## 3. Lista finale prima di aprire a tutti i punti vendita

- [ ] Settimana di prova senza differenze col quaderno
- [ ] Informativa completata e verificata (bozza in `docs/INFORMATIVA.md`), esposta al banco
- [ ] Punti vendita veri creati dal pannello, prove disattivate
- [ ] Account dei dipendenti creati, password provvisorie cambiate, app sulla schermata Home
- [ ] Primo backup fatto e copiato su chiavetta
- [ ] Repository GitHub privato
