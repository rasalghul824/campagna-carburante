/**
 * Prova di ripristino completa: dati in un database → backup (come fa lo script)
 * → database nuovo con le migrazioni → script di ripristino → stessi dati e saldi.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { assegna, come, creaPuntoVendita, creaUtente, errore, preparaDatabase, rifornisci } from "./aiuti";
import { ORDINE, TABELLE_RIPRISTINO, sqlRipristino, type DatiRipristino } from "@/lib/dominio/ripristino";

let origine: Client;
let destinazione: Client;
let titolare: string;
let mario: string;

async function esporta(db: Client): Promise<DatiRipristino> {
  const dati = {} as DatiRipristino;
  for (const t of TABELLE_RIPRISTINO) {
    const ordine = ORDINE[t].split(", ").map((c) => `x.${c}`).join(", ");
    const { rows } = await db.query(`select coalesce(jsonb_agg(to_jsonb(x) order by ${ordine}), '[]') as j from public.${t} x`);
    dati[t] = rows[0].j;
  }
  return dati;
}

const saldi = (db: Client) =>
  db
    .query(
      "select punto_vendita, targa, litri_totali::text, litri_disponibili::text, riscossioni, euro_riscossi::text from public.riepilogo_tessere order by punto_vendita, targa",
    )
    .then((r) => r.rows);

beforeAll(async () => {
  origine = await preparaDatabase("test_ripristino_origine");
  titolare = await creaUtente(origine, { nomeUtente: "titolare", ruolo: "titolare" });
  mario = await creaUtente(origine, { nomeUtente: "mario", nome: "Mario «il veloce» O'Brien" });
  const roma = await creaPuntoVendita(origine, "Roma $$ dei Rutuli 'centro'");
  const ostia = await creaPuntoVendita(origine, "Ostia");
  await assegna(origine, mario, roma);

  // Un po' di storia: rifornimenti, uno annullato, un premio con avanzo, due punti vendita.
  let tessera = 0;
  for (const l of [150, 150, 150, 150, 120]) tessera = (await rifornisci(origine, mario, roma, "AB123CD", l)).tessera;
  const { rifornimento } = await rifornisci(origine, mario, roma, "AB123CD", 30);
  await come(origine, { tipo: "utente", id: titolare }, async () => {
    await origine.query("select public.annulla_rifornimento($1, 'letto male')", [rifornimento]);
    await origine.query("select * from public.registra_premio($1)", [tessera]);
  }, { conferma: true });
  await rifornisci(origine, titolare, ostia, "AB123CD", 45.5);
  await origine.query("insert into public.registro_attivita (utente_id, azione, dettagli) values ($1, 'accesso', '{\"nota\":\"$ripristino0$\"}')", [mario]);

  destinazione = await preparaDatabase("test_ripristino_destinazione");
});

afterAll(async () => {
  await origine?.end();
  await destinazione?.end();
});

describe("ripristino da backup", () => {
  it("ricostruisce punti vendita, accessi, dati, date, autori, annullamenti e saldi identici", async () => {
    const dati = await esporta(origine);
    // Gli account si ricreano prima, con gli stessi id (come fa `npm run ripristina`).
    const account = await origine.query("select id, email from auth.users");
    for (const a of account.rows) await destinazione.query("insert into auth.users (id, email) values ($1, $2)", [a.id, a.email]);

    await destinazione.query(sqlRipristino(dati));

    const dopo = await esporta(destinazione);
    for (const t of TABELLE_RIPRISTINO) expect(dopo[t], t).toEqual(dati[t]);
    expect(await saldi(destinazione)).toEqual(await saldi(origine));
    expect((await saldi(destinazione)).length).toBe(2);
  });

  it("dopo il ripristino le regole funzionano di nuovo e i numeri progressivi ripartono giusti", async () => {
    await destinazione.query("begin");
    const e = await errore(destinazione, "delete from public.rifornimenti");
    await destinazione.query("rollback");
    expect(e?.message).toMatch(/non si cancellano/);
    const { rows: pv } = await destinazione.query("select id from public.punti_vendita where nome = 'Ostia'");
    const nuovo = await rifornisci(destinazione, titolare, Number(pv[0].id), "NUOVA01", 10);
    const max = await destinazione.query("select max(id) as m from public.tessere where targa <> 'NUOVA01'");
    expect(nuovo.tessera).toBeGreaterThan(Number(max.rows[0].m));
    // Il dipendente ripristinato vede ancora solo il suo punto vendita.
    const visti = await come(destinazione, { tipo: "utente", id: mario }, async () =>
      (await destinazione.query("select nome from public.punti_vendita")).rows.map((r) => r.nome));
    expect(visti).toEqual(["Roma $$ dei Rutuli 'centro'"]);
  });

  it("rifiuta il ripristino su un database che contiene già dati", async () => {
    const dati = await esporta(origine);
    await expect(destinazione.query(sqlRipristino(dati))).rejects.toThrow(/non è vuoto/);
    await destinazione.query("rollback").catch(() => {});
  });
});
