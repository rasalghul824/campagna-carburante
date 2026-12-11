/**
 * Profili, registro, punti vendita e accessi: chi vede e chi modifica cosa.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { assegna, come, creaPuntoVendita, creaUtente, errore, preparaDatabase } from "./aiuti";

let db: Client;
let titolare: string;
let mario: string;
let luca: string;
let ex: string;
let roma: number;
let ostia: number;
let chiuso: number;

beforeAll(async () => {
  db = await preparaDatabase("test_personale");
  titolare = await creaUtente(db, { nomeUtente: "titolare", ruolo: "titolare" });
  mario = await creaUtente(db, { nomeUtente: "mario" });
  luca = await creaUtente(db, { nomeUtente: "luca" });
  ex = await creaUtente(db, { nomeUtente: "ex.dipendente", attivo: false });
  roma = await creaPuntoVendita(db, "Roma Rutuli");
  ostia = await creaPuntoVendita(db, "Ostia");
  chiuso = await creaPuntoVendita(db, "Chiuso", false);
  await assegna(db, mario, roma);
  await assegna(db, mario, chiuso);
  await assegna(db, luca, ostia);
  await assegna(db, ex, roma);
});

afterAll(async () => {
  await db?.end();
});

const leggi = async (sql: string, valori: unknown[] = []) => (await db.query(sql, valori)).rows;

describe("profili", () => {
  it("il dipendente vede solo il proprio profilo; il titolare tutti", async () => {
    const visti = await come(db, { tipo: "utente", id: mario }, () => leggi("select nome_utente from public.profili"));
    expect(visti).toEqual([{ nome_utente: "mario" }]);
    const tutti = await come(db, { tipo: "utente", id: titolare }, () => leggi("select count(*)::int as n from public.profili"));
    expect(tutti[0].n).toBe(4);
  });

  it("il dipendente non si promuove e non tocca i colleghi", async () => {
    await come(db, { tipo: "utente", id: mario }, async () => {
      await db.query("update public.profili set ruolo = 'titolare' where id = $1", [mario]);
      await db.query("update public.profili set attivo = false where id = $1", [luca]);
    });
    expect(await leggi("select ruolo, (select attivo from public.profili where id = $2) as luca from public.profili where id = $1", [mario, luca]))
      .toEqual([{ ruolo: "dipendente", luca: true }]);
  });

  it("il titolare disattiva un dipendente (finisce nel registro) ma non sé stesso", async () => {
    await come(db, { tipo: "utente", id: titolare }, async () => {
      await db.query("update public.profili set attivo = false where id = $1", [luca]);
      const reg = await leggi("select azione, dettagli->>'attivo' as attivo from public.registro_attivita order by id desc limit 1");
      expect(reg).toEqual([{ azione: "profilo_modificato", attivo: "false" }]);
      const e = await errore(db, "update public.profili set attivo = false where id = $1", [titolare]);
      expect(e?.code).toBe("42501");
    });
  });

  it("il nome utente non cambia; dall'app non si creano profili", async () => {
    await come(db, { tipo: "utente", id: titolare }, async () => {
      expect((await errore(db, "update public.profili set nome_utente = 'altro' where id = $1", [mario]))?.code).toBe("42501");
      expect((await errore(db, "insert into public.profili (id, nome, nome_utente) values (gen_random_uuid(), 'x', 'xxx')"))?.code).toBe("42501");
    });
  });

  it("nome utente: solo minuscole, cifre e . _ -", async () => {
    await come(db, { tipo: "servizio" }, async () => {
      const e = await errore(db, "insert into public.profili (id, nome, nome_utente) values ($1, 'X', 'Mario Rossi')", [mario]);
      expect(e?.code).toBe("23514");
    });
  });
});

describe("punti vendita e accessi", () => {
  it("il dipendente vede solo i punti vendita attivi a cui è assegnato", async () => {
    const visti = await come(db, { tipo: "utente", id: mario }, () => leggi("select nome from public.punti_vendita order by nome"));
    expect(visti).toEqual([{ nome: "Roma Rutuli" }]);
  });

  it("il titolare li vede tutti, anche quelli disattivati", async () => {
    const visti = await come(db, { tipo: "utente", id: titolare }, () => leggi("select count(*)::int as n from public.punti_vendita"));
    expect(visti[0].n).toBe(3);
  });

  it("anonimi e account disattivati non vedono nulla", async () => {
    for (const chi of [{ tipo: "anonimo" as const }, { tipo: "utente" as const, id: ex }]) {
      await come(db, chi, async () => {
        const e = await errore(db, "select * from public.punti_vendita");
        if (e) expect(e.code).toBe("42501");
        else expect((await db.query("select * from public.punti_vendita")).rows).toEqual([]);
      });
    }
  });

  it("solo il titolare crea, rinomina e disattiva punti vendita; nessuno li cancella", async () => {
    await come(db, { tipo: "utente", id: mario }, async () => {
      expect((await errore(db, "insert into public.punti_vendita (nome) values ('Abusivo')"))?.code).toBe("42501");
      await db.query("update public.punti_vendita set nome = 'Cambiato' where id = $1", [roma]);
    });
    await come(db, { tipo: "utente", id: titolare }, async () => {
      await db.query("insert into public.punti_vendita (nome, indirizzo) values ('Fiumicino', 'Via del Porto 1')");
      await db.query("update public.punti_vendita set attivo = false where id = $1", [ostia]);
      const reg = await leggi("select azione from public.registro_attivita order by id desc limit 2");
      expect(reg.map((r) => r.azione)).toEqual(["punto_vendita_modificato", "punto_vendita_creato"]);
      expect((await errore(db, "delete from public.punti_vendita where id = $1", [chiuso]))?.code).toBe("42501");
    });
    expect((await leggi("select nome from public.punti_vendita where id = $1", [roma]))[0].nome).toBe("Roma Rutuli");
  });

  it("solo il titolare assegna e toglie gli accessi (scritto nel registro)", async () => {
    await come(db, { tipo: "utente", id: mario }, async () => {
      expect((await errore(db, "insert into public.accessi values ($1, $2)", [mario, ostia]))?.code).toBe("42501");
    });
    await come(db, { tipo: "utente", id: titolare }, async () => {
      await db.query("insert into public.accessi (profilo_id, punto_vendita_id) values ($1, $2)", [mario, ostia]);
      await db.query("delete from public.accessi where profilo_id = $1 and punto_vendita_id = $2", [mario, roma]);
      const reg = await leggi("select azione from public.registro_attivita order by id desc limit 2");
      expect(reg.map((r) => r.azione)).toEqual(["accesso_tolto", "accesso_dato"]);
    });
  });
});

describe("registro attività", () => {
  it("non si modifica né si cancella, nemmeno con la chiave segreta", async () => {
    await come(db, { tipo: "utente", id: titolare }, () =>
      db.query("insert into public.registro_attivita (azione) values ('prova_registro')"),
    { conferma: true });
    for (const chi of [{ tipo: "utente" as const, id: titolare }, { tipo: "servizio" as const }]) {
      await come(db, chi, async () => {
        expect((await errore(db, "update public.registro_attivita set azione = 'falso'"))?.code).toBe("42501");
        expect((await errore(db, "delete from public.registro_attivita"))?.code).toBe("42501");
      });
    }
  });

  it("solo il titolare lo legge; un dipendente scrive solo a proprio nome", async () => {
    await come(db, { tipo: "utente", id: mario }, async () => {
      expect(await leggi("select * from public.registro_attivita")).toEqual([]);
      const e = await errore(db, "insert into public.registro_attivita (utente_id, azione) values ($1, 'finta')", [titolare]);
      expect(e?.code).toBe("42501");
    });
  });
});
