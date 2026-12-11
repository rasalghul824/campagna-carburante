import { describe, expect, it } from "vitest";
import { nuovoCodiceInvio } from "@/lib/client/codice-invio";
import { messaggioErrore } from "@/lib/errori";
import { dataOra, euro, litri } from "@/lib/formato";

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe("codice d'invio", () => {
  it("è un UUID valido, diverso ogni volta", () => {
    const a = nuovoCodiceInvio();
    expect(a).toMatch(UUID_V4);
    expect(nuovoCodiceInvio()).not.toBe(a);
  });

  it("funziona anche senza crypto.randomUUID (telefono in rete locale, http)", () => {
    const originale = Object.getOwnPropertyDescriptor(crypto, "randomUUID");
    Object.defineProperty(crypto, "randomUUID", { value: undefined, configurable: true });
    try {
      expect(nuovoCodiceInvio()).toMatch(UUID_V4);
    } finally {
      if (originale) Object.defineProperty(crypto, "randomUUID", originale);
      else delete (crypto as { randomUUID?: unknown }).randomUUID;
    }
  });
});

describe("messaggi d'errore", () => {
  it("le regole del database si mostrano in italiano così come sono", () => {
    expect(messaggioErrore({ code: "22023", message: "Il cliente non ha ancora 600 litri: premio non dovuto (già riscosso?)" }))
      .toMatch(/600 litri/);
  });
  it("permessi negati e vincoli tecnici diventano un messaggio comprensibile", () => {
    expect(messaggioErrore({ code: "42501", message: "permission denied for table premi" })).toMatch(/non permessa/);
    expect(messaggioErrore({ code: "23514", message: 'new row for relation "tessere" violates check constraint' })).toBe("Valori non validi.");
    expect(messaggioErrore({ code: "XX000", message: "dettagli interni" })).toMatch(/codice XX000/);
  });
});

describe("formato italiano", () => {
  it("litri, euro e ora italiana", () => {
    expect(litri(1300.5)).toBe("1300,5 L"); // in italiano il punto delle migliaia parte da 5 cifre
    expect(litri(13000.25)).toBe("13.000,25 L");
    expect(euro(10)).toMatch(/^10\s€$/);
    expect(dataOra("2026-12-11T17:30:00Z")).toBe("11/12/2026, 18:30");
  });
});
