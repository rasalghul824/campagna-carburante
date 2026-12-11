import { describe, expect, it } from "vitest";
import { cellaCsv, creaCsv } from "@/lib/dominio/csv";
import { differenzaAccessi, inizioGiornoItalia, leggiFiltriMovimenti, nomeAzione, oggiItalia } from "@/lib/dominio/pannello";

describe("giorni italiani", () => {
  it("il giorno italiano comincia alle 23 UTC d'inverno e alle 22 UTC d'estate", () => {
    expect(inizioGiornoItalia("2026-12-11")).toBe("2026-12-10T23:00:00.000Z");
    expect(inizioGiornoItalia("2026-07-15")).toBe("2026-07-14T22:00:00.000Z");
  });
  it("cambio dell'ora: il 29 marzo 2026 comincia ancora con l'ora solare", () => {
    expect(inizioGiornoItalia("2026-03-29")).toBe("2026-03-28T23:00:00.000Z");
    expect(inizioGiornoItalia("2026-03-30")).toBe("2026-03-29T22:00:00.000Z");
  });
  it("a mezzanotte e mezza italiana è già il giorno dopo", () => {
    expect(oggiItalia(new Date("2026-12-10T23:30:00Z"))).toBe("2026-12-11");
  });
});

describe("filtri dei movimenti", () => {
  const oggi = "2026-12-11";
  it("senza filtri: oggi, tutti i punti vendita", () => {
    expect(leggiFiltriMovimenti({}, oggi)).toEqual({
      puntoVendita: null, dal: oggi, al: oggi, targa: "",
      da: "2026-12-10T23:00:00.000Z", a: "2026-12-11T23:00:00.000Z",
    });
  });
  it("valori strani vengono ignorati, date invertite si raddrizzano, targa normalizzata", () => {
    const f = leggiFiltriMovimenti({ pv: "1; drop", dal: "2026-12-10", al: "2026-12-01", targa: "ab-12%_" }, oggi);
    expect(f).toMatchObject({ puntoVendita: null, dal: "2026-12-01", al: "2026-12-10", targa: "AB12" });
    expect(leggiFiltriMovimenti({ pv: "3", dal: "2026-02-30" }, oggi)).toMatchObject({ puntoVendita: 3, dal: oggi });
  });
  it("al massimo un anno alla volta", () => {
    expect(leggiFiltriMovimenti({ dal: "2020-01-01", al: "2026-12-11" }, oggi).dal).toBe("2025-12-10");
  });
});

describe("accessi ai punti vendita", () => {
  it("calcola cosa aggiungere e cosa togliere", () => {
    expect(differenzaAccessi([1, 2, 3], [2, 4])).toEqual({ aggiungi: [4], togli: [1, 3] });
    expect(differenzaAccessi([], [])).toEqual({ aggiungi: [], togli: [] });
  });
});

describe("CSV per Excel italiano", () => {
  it("separatore ;, virgola decimale, formule neutralizzate, accenti", () => {
    const csv = creaCsv([{ t: "=SOMMA(A1)", l: 45.5 }], [
      { titolo: "Targa", valore: (r) => r.t },
      { titolo: "Litri", valore: (r) => r.l },
    ]);
    expect(csv).toBe("﻿Targa;Litri\r\n'=SOMMA(A1);45,5\r\n");
    expect(cellaCsv('a;"b"')).toBe('"a;""b"""');
  });
});

describe("registro", () => {
  it("nomi leggibili delle azioni", () => {
    expect(nomeAzione("premio_dato")).toBe("Premio riscosso");
    expect(nomeAzione("sconosciuta")).toBe("sconosciuta");
  });
});

describe("filtri dei clienti", () => {
  it("punto vendita numerico, solo da premiare, targa normalizzata", async () => {
    const { leggiFiltriClienti } = await import("@/lib/dominio/pannello");
    expect(leggiFiltriClienti({ pv: "2", solo: "premio", targa: "ab 1%" })).toEqual({ puntoVendita: 2, soloPremio: true, targa: "AB1" });
    expect(leggiFiltriClienti({ pv: "x", solo: "tutti" })).toEqual({ puntoVendita: null, soloPremio: false, targa: "" });
  });
});
