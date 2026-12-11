import "server-only";
import { createClient } from "@supabase/supabase-js";
import { envPubblico } from "@/lib/env";
import { envServer } from "@/lib/server/env";

/**
 * Client con la chiave SEGRETA di Supabase: scavalca le regole del database.
 * Serve solo per ciò che l'app non può fare con la sessione del titolare:
 * creare account e reimpostarne la password. Va usato SOLO dopo
 * richiediTitolare(), e mai per leggere o scrivere dati della campagna.
 */
export function clientAmministratore() {
  const chiave = envServer().SUPABASE_SECRET_KEY;
  if (!chiave) {
    throw new Error("Chiave segreta di Supabase non configurata (SUPABASE_SECRET_KEY su Netlify o in .env.local)");
  }
  return createClient(envPubblico().NEXT_PUBLIC_SUPABASE_URL, chiave, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

/** Password provvisoria: 16 caratteri casuali, da consegnare di persona. */
export function passwordProvvisoria(): string {
  const byte = crypto.getRandomValues(new Uint8Array(12));
  return Buffer.from(byte).toString("base64url");
}
