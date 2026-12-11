import { describe, expect, it } from "vitest";
import {
  emailDaNomeUtente,
  leggiIdPuntoVendita,
  puntoVenditaInUso,
  schemaAccesso,
  schemaCambioPassword,
  schemaNuovoUtente,
} from "@/lib/validazione";

describe("nome utente", () => {
  it("si accede con il nome utente, maiuscole e spazi ai lati non contano", () => {
    const r = schemaAccesso.safeParse({ nomeUtente: "  Mario.Rossi ", password: "password-lunga" });
    expect(r.success && r.data.nomeUtente).toBe("mario.rossi");
  });

  it("rifiuta nomi con spazi, simboli, troppo corti o lunghi", () => {
    for (const n of ["mario rossi", "ma", "mario@rossi", "../admin", "-mario", "a".repeat(31), ""]) {
      expect(schemaNuovoUtente.safeParse({ nomeUtente: n, nome: "X", ruolo: "dipendente" }).success, n).toBe(false);
    }
  });

  it("l'indirizzo interno usa un dominio che non riceve posta", () => {
    expect(emailDaNomeUtente("mario.rossi")).toBe("mario.rossi@utenti.invalid");
  });

  it("stesse regole del database per il nome utente", () => {
    // Uguale al vincolo di public.profili.nome_utente nella migrazione.
    const sql = /^[a-z0-9][a-z0-9._-]{2,29}$/;
    for (const n of ["mario", "m.r_1-x", "abc", "a".repeat(30)]) {
      expect(sql.test(n), n).toBe(true);
      expect(schemaNuovoUtente.safeParse({ nomeUtente: n, nome: "X", ruolo: "dipendente" }).success, n).toBe(true);
    }
  });
});

describe("punto vendita in uso", () => {
  const ammessi = [
    { id: 1, nome: "Roma" },
    { id: 2, nome: "Ostia" },
  ];

  it("vale quello scelto se è tra quelli ammessi dal database", () => {
    expect(puntoVenditaInUso(2, ammessi)).toEqual({ id: 2, nome: "Ostia" });
  });

  it("un punto vendita non ammesso (cookie manomesso o accesso tolto) non vale", () => {
    expect(puntoVenditaInUso(99, ammessi)).toBeNull();
    expect(puntoVenditaInUso(null, ammessi)).toBeNull();
  });

  it("con un solo punto vendita ammesso si usa quello, senza scegliere", () => {
    expect(puntoVenditaInUso(null, [ammessi[0]])).toEqual(ammessi[0]);
    expect(puntoVenditaInUso(null, [])).toBeNull();
  });

  it("il cookie deve contenere un numero intero positivo", () => {
    expect(leggiIdPuntoVendita("12")).toBe(12);
    for (const v of ["0", "-1", "1.5", "12abc", "", undefined, "9".repeat(20)]) {
      expect(leggiIdPuntoVendita(v), String(v)).toBeNull();
    }
  });
});

describe("cambio password", () => {
  it("almeno 10 caratteri, non banale, ripetuta uguale, diversa dalla vecchia", () => {
    const ok = { attuale: "vecchia-password", nuova: "Nuova-Password-1", ripeti: "Nuova-Password-1" };
    expect(schemaCambioPassword.safeParse(ok).success).toBe(true);
    expect(schemaCambioPassword.safeParse({ ...ok, nuova: "corta", ripeti: "corta" }).success).toBe(false);
    expect(schemaCambioPassword.safeParse({ ...ok, nuova: "aaaaaaaaaaaa", ripeti: "aaaaaaaaaaaa" }).success).toBe(false);
    expect(schemaCambioPassword.safeParse({ ...ok, ripeti: "diversa-123456" }).success).toBe(false);
    expect(schemaCambioPassword.safeParse({ ...ok, nuova: ok.attuale, ripeti: ok.attuale }).success).toBe(false);
  });
});
