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

## 11 dicembre 2026 · Fase 2 · Accesso

**Nome utente invece dell'email.** I dipendenti accedono con un nome utente (es. `mario.rossi`). Supabase vuole
un'email: l'app usa un indirizzo interno `nome@utenti.invalid` (dominio riservato che non riceve posta, RFC 2606);
nessuna email viene mai inviata. Il nome utente ha le stesse regole nell'app e nel database.

**Ripreso dal GPL senza cambiamenti di sostanza:** niente proxy davanti alle pagine; ogni pagina e azione controlla
utente, profilo attivo e inattività; il token si rinnova solo in `/sessione` (segnale del browser ogni 4 minuti di
attività); uscita dopo 20 minuti senza toccare lo schermo (25 lato server); cookie httpOnly; cambio password con
verifica di quella attuale. Tolta la verifica in due passaggi.

**Punto vendita di oggi.** Dopo l'accesso: se si lavora in un solo punto vendita si entra direttamente; con più punti
vendita si sceglie da `/punto-vendita`. La scelta sta in un cookie httpOnly di 12 ore, ma vale solo se il punto
vendita è tra quelli che il database concede all'utente in quel momento (un cookie manomesso o un accesso appena
tolto non valgono); comunque ogni scrittura è ricontrollata dalle regole RLS.

**Primo titolare e prove:** `npm run crea-utente` (con `--punto-vendita`, che crea il punto vendita se non esiste),
finché il pannello del titolare (Fase 4) non lo farà dall'app.

**Controprova.** Accettato un punto vendita non concesso; nome utente senza regole: ogni volta un test rosso.
Prova dell'app avviata: senza accesso `/`, `/punto-vendita` e `/account` portano al login; intestazioni di
sicurezza presenti.

## 11 dicembre 2026 · Fase 3 · Schermata del dipendente

**Due passaggi al banco.** Home: targa → **Avanti**. Pagina `/targa/AB123CD`: se in questo punto vendita la tessera
esiste si vedono litri raccolti, quanto manca ai 600 L, premi maturati e ultimi movimenti, poi litri → **Salva**; se
non esiste, avviso "Nuova tessera" (con controllo del formato della targa, perché dopo non si cambia) e
**Crea tessera e salva**. Dopo il salvataggio: **Nuova targa** (cliente successivo) o **Altro rifornimento**.

**Un salvataggio = una chiamata.** L'azione chiama solo `registra_rifornimento`; la pagina si aggiorna con
`refresh()`. Il codice d'invio si crea nel telefono al primo tocco e resta lo stesso per i tocchi ripetuti: il
database ne registra uno. (Su http in rete locale `crypto.randomUUID` non esiste: c'è un'alternativa.)

**Premio in due tocchi.** Con 600 L o più compare "Il cliente riscuote N €": il cliente può anche continuare ad
accumulare; se riscuote, il dipendente tocca e poi **Conferma premio**. Importo e litri tolti li calcola il database.

**Letture in parallelo.** Riepilogo, ultimi rifornimenti e ultimi premi della targa partono insieme.

**Messaggi d'errore.** Le regole del database (es. premio non dovuto) hanno messaggi in italiano e si mostrano così
come sono; permessi negati e vincoli tecnici diventano frasi comprensibili, con il codice per gli altri casi.

**Errore non più nascosto.** Se la lettura dei punti vendita falliva, la pagina diceva "nessun punto vendita": ora
l'errore emerge.

## 11 dicembre 2026 · Fase 4 · Pannello del titolare

**Pagine:** `/titolare` (riepilogo: litri di oggi e totali, premi, clienti da premiare, per punto vendita),
`/titolare/movimenti` (filtri per punto vendita, giorni, targa; annullamento con motivo; export), `/titolare/clienti`
(tessere, chi ha diritto al premio in cima; export), `/titolare/punti-vendita` (crea, rinomina, disattiva),
`/titolare/personale` (crea dipendente con i suoi punti vendita, cambia punti vendita, disattiva, nuova password),
`/titolare/registro` (ultime 300 operazioni con nomi leggibili).

**Totali calcolati dal database.** Migrazione 0002: vista `totali_punti_vendita` (solo lettura, nessun dato
cambia), con "oggi" secondo il giorno italiano. Rispetta le regole RLS: un dipendente vedrebbe solo i suoi.

**Chiave segreta sul server, usata il meno possibile.** Creare account e reimpostare password richiede la chiave
segreta di Supabase (su Netlify, come variabile segreta). Si usa solo in `src/lib/server/admin.ts` e solo dalle azioni
del titolare, dopo `richiediTitolare()`; tutto il resto (punti vendita, accessi, disattivazioni, annullamenti) passa
dalla sessione del titolare, quindi dalle regole del database e dal registro. Un test statico verifica che ogni azione
cominci con il controllo del titolare e che la chiave segreta non sia usata altrove. La nuova password si può
reimpostare solo ai dipendenti; la password provvisoria si vede una volta sola.

**Giorni italiani.** I filtri per data convertono il giorno italiano nell'istante UTC giusto, ora legale compresa
(testato sul cambio d'ora del 29 marzo 2026).

**Export per Excel** (ripreso dal GPL): separatore ";", virgola decimale, accenti, formule neutralizzate; a blocchi da
1000 righe, fino a 50.000.

**Controprova.** Tolto il controllo del titolare da un'azione; usata la chiave segreta in un altro file: ogni volta un
test rosso. Avviata l'app: senza accesso tutte le pagine del pannello portano al login e l'export risponde 404.

## 11 dicembre 2026 · Fase 5 · Collaudo e lancio

**Backup che si controlla da solo** (ripreso dal GPL): `npm run backup` salva tutte le tabelle (punti vendita e
accessi compresi) e gli account, poi ricalcola dal backup il saldo di ogni tessera e lo confronta con il database.

**Ripristino provato a ogni modifica.** `npm run ripristina` ricrea gli account con gli stessi id e prepara
`ripristino.sql`; il test `tests/db/ripristino.test.ts` fa il giro completo e verifica dati e saldi identici, regole
di nuovo attive, numeri progressivi giusti e che un dipendente ripristinato veda ancora solo il suo punto vendita.
La prova su un secondo progetto Supabase vero aspetta un posto libero (piano gratuito: 2 progetti attivi).

**Informativa (bozza).** Rispetto al GPL: niente foto né Gemini; i dati sono negli Stati Uniti (Supabase in Ohio,
Netlify), quindi va indicata la base del trasferimento fuori dall'UE: da verificare con un consulente.

**Collaudo** (`docs/COLLAUDO.md`): una settimana in un solo punto vendita, confronto serale col quaderno, poi gli
altri punti vendita.

**Prime prove online (11/12, 19:45–20:20):** nessun errore del server; azioni in 0,2–0,6 s; la home a volte 3–4 s
quando il server si riaccende dopo una pausa (da riguardare con l'uso vero).

**Controprova.** Ripristino senza riattivare i controlli; backup senza confronto dei saldi: ogni volta un test rosso.
