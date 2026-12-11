/**
 * Targa + litri: tessere per punto vendita, rifornimenti, doppi invii,
 * correzioni del titolare.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client } from "pg";
import { assegna, come, creaPuntoVendita, creaUtente, errore, impostaChi, preparaDatabase, rifornisci, urlDatabase } from "./aiuti";

let db: Client;
let titolare: string;
let mario: string;
let luca: string;
let roma: number;
let ostia: number;

beforeAll(async () => {
  db = await preparaDatabase("test_rifornimenti");
  titolare = await creaUtente(db, { nomeUtente: "titolare", ruolo: "titolare" });
  mario = await creaUtente(db, { nomeUtente: "mario" });
  luca = await creaUtente(db, { nomeUtente: "luca" });
  roma = await creaPuntoVendita(db, "Roma");
  ostia = await creaPuntoVendita(db, "Ostia");
  await assegna(db, mario, roma);
  await assegna(db, luca, ostia);
});

afterAll(async () => {
  await db?.end();
});

const registra = (pv: number, targa: string, litri: number | string, chiave = "gen_random_uuid()") =>
  errore(db, `select * from public.registra_rifornimento($1, $2, $3, ${chiave})`, [pv, targa, litri]);

describe("registra_rifornimento", () => {
  it("targa nuova: crea la tessera e salva i litri; data, ora e autore li mette il database", async () => {
    const r = await rifornisci(db, mario, roma, "AB123CD", 40.5);
    expect(r.nuova).toBe(true);
    const { rows } = await db.query(
      "select litri::float, inserito_da, punto_vendita_id, now() - registrato_il < interval '1 minute' as adesso from public.rifornimenti where id = $1",
      [r.rifornimento],
    );
    expect(rows[0]).toEqual({ litri: 40.5, inserito_da: mario, punto_vendita_id: String(roma), adesso: true });
    const reg = await db.query("select azione from public.registro_attivita where dettagli->>'targa' = 'AB123CD'");
    expect(reg.rows).toEqual([{ azione: "tessera_creata" }]);
  });

  it("targa già presente: aggiunge solo i litri alla stessa tessera", async () => {
    const primo = await rifornisci(db, mario, roma, "CD456EF", 30);
    const secondo = await rifornisci(db, mario, roma, "CD456EF", 20);
    expect(secondo).toMatchObject({ tessera: primo.tessera, nuova: false });
  });

  it("stessa targa in un altro punto vendita = tessera separata", async () => {
    const aRoma = await rifornisci(db, mario, roma, "GH789IL", 30);
    const aOstia = await rifornisci(db, luca, ostia, "GH789IL", 30);
    expect(aOstia.nuova).toBe(true);
    expect(aOstia.tessera).not.toBe(aRoma.tessera);
  });

  it("un dipendente non registra né vede nulla di un punto vendita non suo", async () => {
    await come(db, { tipo: "utente", id: mario }, async () => {
      expect((await registra(ostia, "MN111OP", 30))?.code).toBe("42501");
      expect((await db.query("select * from public.tessere where punto_vendita_id = $1", [ostia])).rows).toEqual([]);
      expect((await db.query("select * from public.rifornimenti where punto_vendita_id = $1", [ostia])).rows).toEqual([]);
      // Nemmeno scrivendo direttamente nelle tabelle.
      expect((await errore(db, "insert into public.tessere (punto_vendita_id, targa) values ($1, 'MN111OP')", [ostia]))?.code).toBe("42501");
    });
  });

  it("il titolare può registrare in ogni punto vendita attivo", async () => {
    const r = await rifornisci(db, titolare, ostia, "TT000TT", 10);
    expect(r.nuova).toBe(true);
  });

  it("anonimi e account disattivati non registrano nulla", async () => {
    const ex = await creaUtente(db, { nomeUtente: "ex.dipendente", attivo: false });
    await assegna(db, ex, roma);
    for (const chi of [{ tipo: "anonimo" as const }, { tipo: "utente" as const, id: ex }]) {
      await come(db, chi, async () => {
        expect((await registra(roma, "XY999ZZ", 30))?.code).toBe("42501");
      });
    }
  });

  it("rifiuta litri a zero, negativi, oltre 150 o con più di due decimali, e targhe non normalizzate", async () => {
    await come(db, { tipo: "utente", id: mario }, async () => {
      for (const litri of [0, -5, 150.01, 40.555]) {
        expect((await registra(roma, "QQ111QQ", litri))?.code, String(litri)).toMatch(/^(22023|23514)$/);
      }
      expect((await registra(roma, "ab 123", 30))?.code).toBe("23514");
      expect((await registra(roma, "QQ111QQ", 150))).toBeNull();
    });
  });

  it("doppio invio (stesso codice): un solo rifornimento, la seconda volta restituisce il primo", async () => {
    await come(db, { tipo: "utente", id: mario }, async () => {
      const chiave = "'aaaaaaaa-0000-4000-8000-000000000001'";
      const a = await db.query(`select * from public.registra_rifornimento($1, 'DD111DD', 25, ${chiave})`, [roma]);
      const b = await db.query(`select * from public.registra_rifornimento($1, 'DD111DD', 25, ${chiave})`, [roma]);
      expect(b.rows[0].id_rifornimento).toBe(a.rows[0].id_rifornimento);
      expect(b.rows[0].tessera_nuova).toBe(false);
      const n = await db.query("select count(*)::int as n from public.rifornimenti where tessera_id = $1", [a.rows[0].id_tessera]);
      expect(n.rows[0].n).toBe(1);
    });
  });

  it("due telefoni con la stessa targa nuova nello stesso istante: una sola tessera", async () => {
    const altro = new Client({ connectionString: urlDatabase("test_rifornimenti") });
    await altro.connect();
    try {
      for (const c of [db, altro]) {
        await c.query("begin");
        await impostaChi(c, { tipo: "utente", id: mario });
      }
      await db.query("select * from public.registra_rifornimento($1, 'SS111SS', 30, gen_random_uuid())", [roma]);
      const secondo = altro.query("select * from public.registra_rifornimento($1, 'SS111SS', 20, gen_random_uuid())", [roma]);
      await new Promise((r) => setTimeout(r, 300));
      await db.query("commit");
      const esito = await secondo;
      await altro.query("commit");
      expect(esito.rows[0].tessera_nuova).toBe(false);
      const { rows } = await db.query(
        "select count(distinct t.id)::int as tessere, count(r.id)::int as rifornimenti from public.tessere t join public.rifornimenti r on r.tessera_id = t.id where t.targa = 'SS111SS'",
      );
      expect(rows[0]).toEqual({ tessere: 1, rifornimenti: 2 });
    } finally {
      await altro.end();
    }
  });
});

describe("niente si cancella, niente si riscrive", () => {
  it("nessuno modifica o cancella un rifornimento, nemmeno il titolare o la chiave segreta", async () => {
    const { rifornimento } = await rifornisci(db, mario, roma, "EE111EE", 30);
    for (const chi of [{ tipo: "utente" as const, id: titolare }, { tipo: "servizio" as const }]) {
      await come(db, chi, async () => {
        expect((await errore(db, "update public.rifornimenti set litri = 90 where id = $1", [rifornimento]))?.code).toBe("42501");
        expect((await errore(db, "delete from public.rifornimenti where id = $1", [rifornimento]))?.code).toBe("42501");
        expect((await errore(db, "delete from public.tessere where targa = 'EE111EE'"))?.code).toBe("42501");
      });
    }
  });

  it("la tessera non cambia targa né punto vendita; il titolare la può solo disattivare", async () => {
    const { tessera } = await rifornisci(db, mario, roma, "FF111FF", 30);
    await come(db, { tipo: "utente", id: titolare }, async () => {
      expect((await errore(db, "update public.tessere set targa = 'FF222FF' where id = $1", [tessera]))?.code).toBe("42501");
      await db.query("update public.tessere set attiva = false where id = $1", [tessera]);
    }, { conferma: true });
    await come(db, { tipo: "utente", id: mario }, async () => {
      expect((await registra(roma, "FF111FF", 30))?.code).toBe("22023");
    });
  });

  it("in un punto vendita disattivato non si registra più", async () => {
    const pv = await creaPuntoVendita(db, "Da chiudere");
    await assegna(db, mario, pv);
    await db.query("update public.punti_vendita set attivo = false where id = $1", [pv]);
    await come(db, { tipo: "utente", id: mario }, async () => {
      expect((await registra(pv, "GG111GG", 30))?.code).toBe("42501");
    });
  });
});

describe("annullamenti", () => {
  it("un dipendente non annulla", async () => {
    const { rifornimento } = await rifornisci(db, mario, roma, "HH111HH", 30);
    await come(db, { tipo: "utente", id: mario }, async () => {
      expect((await errore(db, "select public.annulla_rifornimento($1, 'errore')", [rifornimento]))?.code).toBe("42501");
    });
  });

  it("il titolare annulla con motivo, una volta sola: la riga resta ma non conta", async () => {
    const { tessera, rifornimento } = await rifornisci(db, mario, roma, "JJ111JJ", 30);
    await come(db, { tipo: "utente", id: titolare }, async () => {
      expect((await errore(db, "select public.annulla_rifornimento($1, 'x')", [rifornimento]))?.code).toBe("23514");
      await db.query("select public.annulla_rifornimento($1, 'litri sbagliati')", [rifornimento]);
      expect((await errore(db, "select public.annulla_rifornimento($1, 'di nuovo')", [rifornimento]))?.code).toBe("42501");
      const s = await db.query("select litri_totali::float from public.calcola_riepilogo($1)", [tessera]);
      expect(s.rows[0].litri_totali).toBe(0);
      const reg = await db.query("select azione from public.registro_attivita order by id desc limit 1");
      expect(reg.rows[0].azione).toBe("annulla_rifornimento");
    });
  });
});
