/**
 * Fase 0: verifica che l'ambiente dei test del database funzioni
 * (PostgreSQL 16 + simulazione di Supabase). Dalla Fase 1 qui accanto
 * arrivano i test delle regole vere.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { come, preparaDatabase } from "./aiuti";

let db: Client;
beforeAll(async () => {
  db = await preparaDatabase("prova_ambiente");
});
afterAll(async () => {
  await db?.end();
});

describe("ambiente di prova del database", () => {
  it("simula i ruoli di Supabase e l'utente collegato", async () => {
    const id = "11111111-1111-1111-1111-111111111111";
    const chi = await come(db, { tipo: "utente", id }, async () => {
      const { rows } = await db.query("select current_user as ruolo, auth.uid()::text as utente");
      return rows[0];
    });
    expect(chi).toEqual({ ruolo: "authenticated", utente: id });
  });

  it("l'anonimo non ha un utente", async () => {
    const utente = await come(db, { tipo: "anonimo" }, async () => {
      const { rows } = await db.query("select auth.uid() as utente");
      return rows[0].utente;
    });
    expect(utente).toBeNull();
  });
});
