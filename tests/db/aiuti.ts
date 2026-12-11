import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";

const RADICE = join(__dirname, "..", "..");

/**
 * Crea un database nuovo e vuoto, applica lo "shim" di Supabase e tutte
 * le migrazioni in ordine. Ogni file di test lavora sul suo database.
 */
export async function preparaDatabase(nome: string) {
  const base = process.env.DATABASE_URL ?? "postgres://postgres@localhost:5432/postgres";
  const admin = new Client({ connectionString: base });
  await admin.connect();
  await admin.query(`drop database if exists ${nome} with (force)`);
  await admin.query(`create database ${nome}`);
  await admin.end();

  const db = new Client({ connectionString: urlDatabase(nome) });
  await db.connect();

  await db.query(readFileSync(join(RADICE, "tests/db/shim-supabase.sql"), "utf8"));
  const cartella = join(RADICE, "supabase/migrations");
  for (const file of readdirSync(cartella).filter((f) => f.endsWith(".sql")).sort()) {
    await db.query(readFileSync(join(cartella, file), "utf8"));
  }
  return db;
}

/** Indirizzo del database di prova (per aprire una seconda connessione nei test di concorrenza). */
export function urlDatabase(nome: string): string {
  const url = new URL(process.env.DATABASE_URL ?? "postgres://postgres@localhost:5432/postgres");
  url.pathname = `/${nome}`;
  return url.toString();
}

export async function creaUtente(
  db: Client,
  dati: { nomeUtente: string; nome?: string; ruolo?: "titolare" | "dipendente"; attivo?: boolean },
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    "insert into auth.users (email) values ($1) returning id",
    [`${dati.nomeUtente}@utenti.test`],
  );
  const id = rows[0].id;
  await db.query(
    "insert into public.profili (id, nome, nome_utente, ruolo, attivo) values ($1, $2, $3, $4, $5)",
    [id, dati.nome ?? dati.nomeUtente, dati.nomeUtente, dati.ruolo ?? "dipendente", dati.attivo ?? true],
  );
  return id;
}

/** Punto vendita creato direttamente (come farebbe uno script con la chiave segreta). */
export async function creaPuntoVendita(db: Client, nome: string, attivo = true): Promise<number> {
  const { rows } = await db.query<{ id: string }>(
    "insert into public.punti_vendita (nome, attivo) values ($1, $2) returning id",
    [nome, attivo],
  );
  return Number(rows[0].id);
}

export async function assegna(db: Client, profilo: string, puntoVendita: number) {
  await db.query("insert into public.accessi (profilo_id, punto_vendita_id) values ($1, $2)", [profilo, puntoVendita]);
}

type Chi = { tipo: "anonimo" } | { tipo: "utente"; id: string } | { tipo: "servizio" };

/**
 * Esegue `fn` con i permessi di qualcuno, come farebbe Supabase con il suo
 * token. Tutto avviene in una transazione annullata alla fine, così i test
 * non si influenzano tra loro; con `conferma: true` invece resta salvato.
 */
export async function come<T>(db: Client, chi: Chi, fn: () => Promise<T>, opzioni: { conferma?: boolean } = {}): Promise<T> {
  await db.query("begin");
  let riuscito = false;
  try {
    await impostaChi(db, chi);
    const risultato = await fn();
    riuscito = true;
    return risultato;
  } finally {
    await db.query(riuscito && opzioni.conferma ? "commit" : "rollback");
  }
}

/** Dentro una transazione già aperta: da qui in poi si agisce come `chi`. */
export async function impostaChi(db: Client, chi: Chi) {
  if (chi.tipo === "anonimo") {
    await db.query("set local role anon");
  } else if (chi.tipo === "servizio") {
    await db.query("set local role service_role");
  } else {
    await db.query("set local role authenticated");
    await db.query("select set_config('request.jwt.claim.sub', $1, true)", [chi.id]);
    await db.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify({ sub: chi.id, role: "authenticated" }),
    ]);
  }
}

/** Rifornimento registrato e salvato da un utente, come fa l'app. */
export async function rifornisci(db: Client, utente: string, puntoVendita: number, targa: string, litri: number) {
  return come(
    db,
    { tipo: "utente", id: utente },
    async () => {
      const { rows } = await db.query<{ id_tessera: string; id_rifornimento: string; tessera_nuova: boolean }>(
        "select * from public.registra_rifornimento($1, $2, $3, gen_random_uuid())",
        [puntoVendita, targa, litri],
      );
      return { tessera: Number(rows[0].id_tessera), rifornimento: Number(rows[0].id_rifornimento), nuova: rows[0].tessera_nuova };
    },
    { conferma: true },
  );
}

/** Esegue una query e restituisce l'errore (o null se è andata a buon fine). */
export async function errore(db: Client, sql: string, valori: unknown[] = []) {
  await db.query("savepoint prova");
  try {
    await db.query(sql, valori);
    await db.query("release savepoint prova");
    return null;
  } catch (e) {
    await db.query("rollback to savepoint prova");
    return e as Error & { code?: string };
  }
}
