import { describe, expect, it } from "vitest";
import { leggiEnvPubblico } from "@/lib/env";
import { BONUS_EURO, LITRI_MASSIMI_RIGA, SOGLIA_LITRI } from "@/lib/dominio/regole";

describe("configurazione pubblica", () => {
  const valida = {
    NEXT_PUBLIC_SUPABASE_URL: "https://abcd.supabase.co",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_1234567890abcdef",
  };

  it("accetta una configurazione corretta", () => {
    expect(leggiEnvPubblico(valida)).toEqual(valida);
  });

  it("segnala per nome le variabili mancanti", () => {
    expect(() => leggiEnvPubblico({})).toThrow(/NEXT_PUBLIC_SUPABASE_URL[\s\S]*NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/);
  });

  it("rifiuta http fuori dal computer locale", () => {
    expect(() => leggiEnvPubblico({ ...valida, NEXT_PUBLIC_SUPABASE_URL: "http://abcd.supabase.co" })).toThrow(/https/);
    expect(leggiEnvPubblico({ ...valida, NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321" })).toBeTruthy();
  });

  it("blocca la chiave segreta messa per sbaglio al posto di quella pubblica", () => {
    expect(() =>
      leggiEnvPubblico({ ...valida, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_secret_1234567890abcdef" }),
    ).toThrow(/PUBBLICABILE/);
  });
});

describe("regole della campagna", () => {
  it("5 € ogni 600 litri, massimo 150 litri per rifornimento", () => {
    expect([SOGLIA_LITRI, BONUS_EURO, LITRI_MASSIMI_RIGA]).toEqual([600, 5, 150]);
  });
});
