import { z } from "zod";

/**
 * Accesso con nome utente (es. mario.rossi) invece dell'email: i dipendenti non
 * devono avere un indirizzo. Supabase però vuole un'email: si usa un indirizzo
 * interno costruito dal nome utente, su un dominio riservato che non riceve posta
 * (.invalid, RFC 2606). Nessuna email viene mai inviata.
 */
export const DOMINIO_UTENTI = "utenti.invalid";

export const schemaNomeUtente = z
  .string({ message: "Nome utente obbligatorio" })
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9][a-z0-9._-]{2,29}$/, "Nome utente: 3–30 tra lettere minuscole, cifre, punto, trattino");

export function emailDaNomeUtente(nomeUtente: string): string {
  return `${nomeUtente}@${DOMINIO_UTENTI}`;
}

export const schemaAccesso = z.object({
  nomeUtente: schemaNomeUtente,
  password: z.string().min(8, "Password troppo corta").max(128),
});

/** Dati per creare un account (script crea-utente e, dalla Fase 4, pannello del titolare). */
export const schemaNuovoUtente = z.object({
  nomeUtente: schemaNomeUtente,
  nome: z.string({ message: "Nome obbligatorio" }).trim().min(1, "Nome obbligatorio").max(80),
  ruolo: z.enum(["titolare", "dipendente"], { message: "Ruolo: titolare oppure dipendente" }),
});

/** Cambio password: almeno 10 caratteri, diversa dalla vecchia, ripetuta uguale. */
export const schemaCambioPassword = z
  .object({
    attuale: z.string().min(1, "Scrivi la password attuale").max(128),
    nuova: z
      .string()
      .min(10, "La nuova password deve avere almeno 10 caratteri")
      .max(128)
      .refine((p) => new Set(p).size >= 5, "La nuova password è troppo semplice"),
    ripeti: z.string(),
  })
  .refine((d) => d.nuova === d.ripeti, { message: "Le due password nuove non coincidono", path: ["ripeti"] })
  .refine((d) => d.nuova !== d.attuale, { message: "La nuova password deve essere diversa da quella attuale", path: ["nuova"] });

/** Il punto vendita scelto (dal cookie): un numero intero positivo, altrimenti nulla. */
export function leggiIdPuntoVendita(valore: unknown): number | null {
  if (typeof valore !== "string" || !/^[1-9]\d{0,14}$/.test(valore)) return null;
  return Number(valore);
}

export type PuntoVendita = { id: number; nome: string };

/**
 * Punto vendita in uso: quello scelto se è tra quelli ammessi; se ne è ammesso
 * uno solo, quello; altrimenti nessuno (va scelto).
 */
export function puntoVenditaInUso(scelto: number | null, ammessi: readonly PuntoVendita[]): PuntoVendita | null {
  const trovato = ammessi.find((p) => p.id === scelto);
  if (trovato) return trovato;
  return ammessi.length === 1 ? ammessi[0] : null;
}
