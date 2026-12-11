/**
 * Totali per punto vendita (migrazione 0002) e letture del pannello.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { assegna, come, creaPuntoVendita, creaUtente, preparaDatabase, rifornisci } from "./aiuti";

let db: Client;
let titolare: string;
let mario: string;
let roma: number;
let ostia: number;

beforeAll(async () => {
  db = await preparaDatabase("test_pannello");
  titolare = await creaUtente(db, { nomeUtente: "titolare", ruolo: "titolare" });
  mario = await creaUtente(db, { nomeUtente: "mario" });
  roma = await creaPuntoVendita(db, "Roma");
  ostia = await creaPuntoVendita(db, "Ostia");
  await assegna(db, mario, roma);

  for (const l of [150, 150, 150, 150, 40]) await rifornisci(db, mario, roma, "AA111AA", l); // 640 L: da premiare
  await rifornisci(db, mario, roma, "BB111BB", 30);
  const { rifornimento } = await rifornisci(db, titolare, ostia, "AA111AA", 50);
  await come(db, { tipo: "utente", id: titolare }, () => db.query("select public.annulla_rifornimento($1, 'prova')", [rifornimento]), { conferma: true });
  for (const l of [150, 150, 150, 150]) await rifornisci(db, titolare, ostia, "CC111CC", l);
  const { rows } = await db.query("select id from public.tessere where targa = 'CC111CC'");
  await come(db, { tipo: "utente", id: titolare }, () => db.query("select * from public.registra_premio($1)", [rows[0].id]), { conferma: true });
  // Un rifornimento di "ieri" (ora italiana) non conta in quelli di oggi.
  await db.query("alter table public.rifornimenti disable trigger rifornimenti_solo_annullamento");
  await db.query(
    "update public.rifornimenti set registrato_il = ((now() at time zone 'Europe/Rome')::date::timestamp at time zone 'Europe/Rome') - interval '1 minute' where litri = 30",
  );
  await db.query("alter table public.rifornimenti enable trigger rifornimenti_solo_annullamento");
});

afterAll(async () => {
  await db?.end();
});

const totali = (chi: string) =>
  come(db, { tipo: "utente", id: chi }, async () => {
    const { rows } = await db.query(
      `select nome, tessere, litri::float, rifornimenti, litri_oggi::float, rifornimenti_oggi, riscossioni, euro::float, da_premiare
       from public.totali_punti_vendita order by nome`,
    );
    return rows;
  });

describe("totali per punto vendita", () => {
  it("il titolare vede i totali di tutti i punti vendita (annullati esclusi, oggi = giorno italiano)", async () => {
    expect(await totali(titolare)).toEqual([
      { nome: "Ostia", tessere: 2, litri: 600, rifornimenti: 4, litri_oggi: 600, rifornimenti_oggi: 4, riscossioni: 1, euro: 5, da_premiare: 0 },
      { nome: "Roma", tessere: 2, litri: 670, rifornimenti: 6, litri_oggi: 640, rifornimenti_oggi: 5, riscossioni: 0, euro: 0, da_premiare: 1 },
    ]);
  });

  it("un dipendente vede solo i suoi punti vendita; l'anonimo niente", async () => {
    expect((await totali(mario)).map((r) => r.nome)).toEqual(["Roma"]);
    const anon = await come(db, { tipo: "anonimo" }, async () => {
      try {
        return (await db.query("select * from public.totali_punti_vendita")).rows.length;
      } catch (e) {
        return (e as { code?: string }).code;
      }
    });
    expect(anon).toBe("42501");
  });
});
