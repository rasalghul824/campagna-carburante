/**
 * Premi: 5 € ogni 600 litri interi, i litri avanzati restano.
 * Importo e litri li calcola il database; niente doppioni.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client } from "pg";
import { calcolaSaldo, type PremioPerSaldo, type RifornimentoPerSaldo } from "@/lib/dominio/saldo";
import { BONUS_EURO, LITRI_MASSIMI_RIGA, SOGLIA_LITRI } from "@/lib/dominio/regole";
import { assegna, come, creaPuntoVendita, creaUtente, errore, impostaChi, preparaDatabase, rifornisci, urlDatabase } from "./aiuti";

let db: Client;
let titolare: string;
let mario: string;
let roma: number;

beforeAll(async () => {
  db = await preparaDatabase("test_premi");
  titolare = await creaUtente(db, { nomeUtente: "titolare", ruolo: "titolare" });
  mario = await creaUtente(db, { nomeUtente: "mario" });
  roma = await creaPuntoVendita(db, "Roma");
  await assegna(db, mario, roma);
});

afterAll(async () => {
  await db?.end();
});

/** Tessera con questi rifornimenti, registrati da Mario. */
async function tessera(targa: string, litri: number[]): Promise<number> {
  let id = 0;
  for (const l of litri) id = (await rifornisci(db, mario, roma, targa, l)).tessera;
  return id;
}

async function riepilogo(id: number) {
  const { rows } = await db.query(
    `select litri_totali::float, litri_disponibili::float, premi_maturati, euro_maturati::float,
            litri_mancanti::float, diritto_premio, riscossioni, euro_riscossi::float
     from public.calcola_riepilogo($1)`,
    [id],
  );
  const r = rows[0];
  return {
    litriTotali: r.litri_totali,
    litriDisponibili: r.litri_disponibili,
    premiMaturati: r.premi_maturati,
    euroMaturati: r.euro_maturati,
    litriMancanti: r.litri_mancanti,
    dirittoPremio: r.diritto_premio,
    riscossioni: r.riscossioni,
    euroRiscossi: r.euro_riscossi,
  };
}

const premio = (id: number) =>
  db.query<{ quantita: number; euro: string; litri_azzerati: string }>("select * from public.registra_premio($1)", [id]);

describe("regole uguali in app e database", () => {
  it("soglia, euro e litri massimi coincidono", async () => {
    const { rows } = await db.query(
      "select public.soglia_litri()::float as s, public.euro_premio()::float as e, public.litri_massimi_riga()::float as m",
    );
    expect(rows[0]).toEqual({ s: SOGLIA_LITRI, e: BONUS_EURO, m: LITRI_MASSIMI_RIGA });
  });
});

describe("registra_premio", () => {
  it("600 L: 5 €, il saldo torna a 0; scritto nel registro a nome di chi lo dà", async () => {
    const id = await tessera("PA111PA", [150, 150, 150, 150]);
    await come(db, { tipo: "utente", id: mario }, async () => {
      const { rows } = await premio(id);
      expect(rows[0]).toEqual({ quantita: 1, euro: "5.00", litri_azzerati: "600.00" });
      expect(await riepilogo(id)).toMatchObject({ litriDisponibili: 0, riscossioni: 1, euroRiscossi: 5 });
      await db.query("reset role"); // il registro lo legge solo il titolare
      const reg = await db.query("select utente_id, azione from public.registro_attivita order by id desc limit 1");
      expect(reg.rows[0]).toEqual({ utente_id: mario, azione: "premio_dato" });
    });
  });

  it("il cliente accumula 1.300 L: riscuote 10 € e restano 100 L", async () => {
    const id = await tessera("PB111PB", [130, 130, 130, 130, 130, 130, 130, 130, 130, 130]);
    expect(await riepilogo(id)).toMatchObject({ litriDisponibili: 1300, premiMaturati: 2, euroMaturati: 10, dirittoPremio: true });
    await come(db, { tipo: "utente", id: mario }, async () => {
      const { rows } = await premio(id);
      expect(rows[0]).toEqual({ quantita: 2, euro: "10.00", litri_azzerati: "1200.00" });
      expect(await riepilogo(id)).toMatchObject({ litriDisponibili: 100, premiMaturati: 0, litriMancanti: 500, euroRiscossi: 10 });
    });
  });

  it("sotto i 600 L il premio è rifiutato", async () => {
    const id = await tessera("PC111PC", [150, 150, 150, 149.99]);
    await come(db, { tipo: "utente", id: mario }, async () => {
      const e = await errore(db, "select * from public.registra_premio($1)", [id]);
      expect(e?.code).toBe("22023");
    });
  });

  it("doppio tocco: il secondo premio è rifiutato", async () => {
    const id = await tessera("PD111PD", [150, 150, 150, 150, 100]);
    await come(db, { tipo: "utente", id: mario }, async () => {
      await premio(id);
      const e = await errore(db, "select * from public.registra_premio($1)", [id]);
      expect(e?.message).toMatch(/già riscosso/);
      expect(await riepilogo(id)).toMatchObject({ litriDisponibili: 100, riscossioni: 1 });
    });
  });

  it("importo e litri non si falsificano scrivendo direttamente nella tabella", async () => {
    const id = await tessera("PE111PE", [150, 150, 150, 150]);
    await come(db, { tipo: "utente", id: mario }, async () => {
      const e = await errore(db, "insert into public.premi (tessera_id, euro, quantita) values ($1, 500, 100)", [id]);
      expect(e?.code).toBe("42501");
      await db.query("insert into public.premi (tessera_id) values ($1)", [id]);
      const { rows } = await db.query("select euro::float, quantita from public.premi where tessera_id = $1", [id]);
      expect(rows).toEqual([{ euro: 5, quantita: 1 }]);
    });
  });

  it("annullare un premio (solo titolare) restituisce i litri", async () => {
    const id = await tessera("PF111PF", [150, 150, 150, 150]);
    const { rows } = await come(db, { tipo: "utente", id: mario }, () => premio(id), { conferma: true });
    expect(rows[0].quantita).toBe(1);
    const { rows: p } = await db.query("select id from public.premi where tessera_id = $1", [id]);
    await come(db, { tipo: "utente", id: mario }, async () => {
      expect((await errore(db, "select public.annulla_premio($1, 'sbagliato')", [p[0].id]))?.code).toBe("42501");
    });
    await come(db, { tipo: "utente", id: titolare }, async () => {
      await db.query("select public.annulla_premio($1, 'dato per errore')", [p[0].id]);
      expect(await riepilogo(id)).toMatchObject({ litriDisponibili: 600, dirittoPremio: true, riscossioni: 0 });
    });
  });
});

describe("due premi nello stesso istante sulla stessa tessera", () => {
  it("ne passa uno solo", async () => {
    const id = await tessera("PG111PG", [150, 150, 150, 150]);
    const altro = new Client({ connectionString: urlDatabase("test_premi") });
    await altro.connect();
    try {
      for (const c of [db, altro]) {
        await c.query("begin");
        await impostaChi(c, { tipo: "utente", id: mario });
      }
      await db.query("select * from public.registra_premio($1)", [id]); // A: tessera bloccata
      const secondo = altro.query("select * from public.registra_premio($1)", [id]).then(
        () => "registrato",
        (e: { code?: string }) => e.code,
      ); // B: aspetta A
      await new Promise((r) => setTimeout(r, 300));
      await db.query("commit");
      expect(await secondo).toBe("22023");
      await altro.query("rollback");
      expect(await riepilogo(id)).toMatchObject({ litriDisponibili: 0, riscossioni: 1 });
    } finally {
      await altro.end();
    }
  });
});

describe("il calcolo del database e quello dell'app coincidono", () => {
  it("su 40 tessere con rifornimenti, premi e annullamenti casuali", async () => {
    let seme = 42;
    const caso = () => {
      seme = (seme * 1103515245 + 12345) % 2 ** 31;
      return seme / 2 ** 31;
    };

    for (let n = 0; n < 40; n++) {
      const targa = `ZZ${String(n).padStart(3, "0")}ZZ`;
      const rifornimenti: (RifornimentoPerSaldo & { id: number })[] = [];
      const premi: PremioPerSaldo[] = [];
      const giri = 1 + Math.floor(caso() * 4);
      let id = 0;
      for (let g = 0; g < giri; g++) {
        const quanti = Math.floor(caso() * 18);
        for (let k = 0; k < quanti; k++) {
          const litri = Math.round((5 + caso() * 70) * 100) / 100;
          const r = await rifornisci(db, mario, roma, targa, litri);
          id = r.tessera;
          rifornimenti.push({ id: r.rifornimento, litri, annullato: false });
        }
        // Ogni tanto il titolare annulla un rifornimento.
        const daAnnullare = rifornimenti.find((r) => !r.annullato && caso() < 0.08);
        if (daAnnullare) {
          await come(db, { tipo: "utente", id: titolare }, () =>
            db.query("select public.annulla_rifornimento($1, 'prova')", [daAnnullare.id]), { conferma: true });
          daAnnullare.annullato = true;
        }
        // Il cliente riscuote solo se ha diritto e se gli va (a volte accumula).
        if (id && calcolaSaldo(rifornimenti, premi).dirittoPremio && caso() < 0.6) {
          const { rows } = await come(db, { tipo: "utente", id: mario }, () => premio(id), { conferma: true });
          const annullato = caso() < 0.15;
          premi.push({ litriAzzerati: Number(rows[0].litri_azzerati), euro: Number(rows[0].euro), annullato });
          if (annullato) {
            const { rows: p } = await db.query("select max(id) as id from public.premi where tessera_id = $1", [id]);
            await come(db, { tipo: "utente", id: titolare }, () =>
              db.query("select public.annulla_premio($1, 'prova')", [p[0].id]), { conferma: true });
          }
        }
      }
      if (!id) continue;
      const atteso = calcolaSaldo(rifornimenti, premi);
      expect(await riepilogo(id), `tessera ${n}`).toEqual(atteso);
    }
  });
});

describe("controllo generale", () => {
  it("tutte le tabelle hanno RLS attivo e anon non ha permessi su tabelle e viste", async () => {
    const senzaRls = await db.query(
      "select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity",
    );
    expect(senzaRls.rows).toEqual([]);
    const anon = await db.query(
      "select distinct table_name from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public'",
    );
    expect(anon.rows).toEqual([]);
  });

  it("anon non esegue nessuna funzione del progetto", async () => {
    const { rows } = await db.query(
      `select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')`,
    );
    expect(rows).toEqual([]);
  });

  it("il personale collegato non esegue le funzioni interne (registro, controlli)", async () => {
    const { rows } = await db.query(
      `select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and has_function_privilege('authenticated', p.oid, 'execute')
       order by 1`,
    );
    expect(rows.map((r) => r.proname)).toEqual([
      "annulla_premio", "annulla_rifornimento", "calcola_riepilogo", "e_personale", "e_titolare", "euro_premio",
      "ha_accesso", "litri_massimi_riga", "registra_premio", "registra_rifornimento", "ruolo_corrente", "soglia_litri",
    ]);
  });

  it("la vista di riepilogo rispetta i punti vendita", async () => {
    const luca = await creaUtente(db, { nomeUtente: "luca" });
    const ostia = await creaPuntoVendita(db, "Ostia");
    await assegna(db, luca, ostia);
    const visti = await come(db, { tipo: "utente", id: luca }, async () =>
      (await db.query("select count(*)::int as n from public.riepilogo_tessere")).rows[0].n);
    expect(visti).toBe(0);
  });
});
