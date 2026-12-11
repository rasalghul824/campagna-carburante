import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { creaClientServer, rinnovoNecessario } from "@/lib/server/supabase";
import {
  COOKIE_ATTIVITA,
  COOKIE_PUNTO_VENDITA,
  MINUTI_INATTIVITA_SERVER,
  PERCORSO_PUNTO_VENDITA,
  PERCORSO_SESSIONE,
  PERCORSO_USCITA,
  inattivitaScaduta,
  type Ruolo,
} from "@/lib/instradamento";
import { leggiIdPuntoVendita, puntoVenditaInUso, type PuntoVendita } from "@/lib/validazione";

export type Utente = {
  id: string;
  nome: string;
  nomeUtente: string;
  ruolo: Ruolo;
};

export type StatoAccesso =
  | { stato: "anonimo" }
  | { stato: "inattivo" }
  | { stato: "da-rinnovare" }
  | { stato: "non-abilitato" }
  | { stato: "ok"; utente: Utente };

/**
 * Stato dell'accesso, letto una volta per richiesta.
 * "anonimo": nessuna sessione valida. "non-abilitato": sessione valida ma
 * profilo assente o disattivato dal titolare.
 * Il profilo si legge con la sessione dell'utente, quindi passa per le
 * regole del database: nessuno può leggere il profilo di un altro.
 */
export const statoAccesso = cache(async function statoAccesso(): Promise<StatoAccesso> {
  const supabase = await creaClientServer();
  const { data: auth } = await supabase.auth.getClaims();
  const id = auth?.claims?.sub;
  if (!id) return rinnovoNecessario(supabase) ? { stato: "da-rinnovare" } : { stato: "anonimo" };

  // Uscita per inattività: l'ora dell'ultima attività la scrivono /sessione
  // (segnale del browser) e il login; cookie httpOnly.
  const attivita = (await cookies()).get(COOKIE_ATTIVITA)?.value;
  if (inattivitaScaduta(attivita, Date.now(), MINUTI_INATTIVITA_SERVER)) return { stato: "inattivo" };

  const { data: profilo, error } = await supabase
    .from("profili")
    .select("id, nome, nome_utente, ruolo, attivo")
    .eq("id", id)
    .maybeSingle();

  if (error) console.error(`[accesso] lettura del profilo non riuscita: ${error.code} ${error.message}`);
  if (error || !profilo || !profilo.attivo) return { stato: "non-abilitato" };
  return {
    stato: "ok",
    utente: { id: profilo.id, nome: profilo.nome, nomeUtente: profilo.nome_utente, ruolo: profilo.ruolo as Ruolo },
  };
});

/** Chi è l'utente collegato; null se non ha fatto l'accesso o non è abilitato. */
export async function utenteCorrente(): Promise<Utente | null> {
  const s = await statoAccesso();
  return s.stato === "ok" ? s.utente : null;
}

/**
 * Per le pagine e le azioni riservate: è il controllo d'accesso dell'app
 * (non c'è un proxy davanti alle pagine), e il database ricontrolla con le
 * sue regole. Senza accesso si torna al login; sessione ferma da troppo o
 * account disattivato: /esci la chiude e porta al login con un messaggio;
 * token scaduto: /sessione lo rinnova.
 */
export async function richiediUtente(): Promise<Utente> {
  const s = await statoAccesso();
  if (s.stato === "anonimo") redirect("/login");
  if (s.stato === "inattivo") redirect(`${PERCORSO_USCITA}?motivo=inattivita`);
  if (s.stato === "da-rinnovare") redirect(PERCORSO_SESSIONE);
  if (s.stato === "non-abilitato") redirect(PERCORSO_USCITA);
  return s.utente;
}

/**
 * Per le pagine del titolare: a un dipendente la pagina risulta inesistente
 * (non gli si rivela nemmeno che esiste).
 */
export async function richiediTitolare(): Promise<Utente> {
  const utente = await richiediUtente();
  if (utente.ruolo !== "titolare") notFound();
  return utente;
}

/**
 * Punti vendita attivi in cui l'utente può lavorare: li sceglie il database
 * (al dipendente restituisce solo quelli assegnati, al titolare tutti).
 */
export const puntiVenditaAmmessi = cache(async function puntiVenditaAmmessi(): Promise<PuntoVendita[]> {
  const supabase = await creaClientServer();
  const { data, error } = await supabase.from("punti_vendita").select("id, nome").eq("attivo", true).order("nome");
  if (error) throw new Error(`Lettura punti vendita non riuscita: ${error.message}`);
  return (data ?? []).map((p) => ({ id: Number(p.id), nome: p.nome }));
});

export type Contesto = { utente: Utente; puntoVendita: PuntoVendita | null; ammessi: PuntoVendita[] };

/** Utente e punto vendita in uso (letti insieme: un solo giro di attesa). */
export async function contesto(): Promise<Contesto> {
  const [utente, ammessi, c] = await Promise.all([richiediUtente(), puntiVenditaAmmessi(), cookies()]);
  const scelto = leggiIdPuntoVendita(c.get(COOKIE_PUNTO_VENDITA)?.value);
  return { utente, ammessi, puntoVendita: puntoVenditaInUso(scelto, ammessi) };
}

/** Per le pagine di lavoro: senza un punto vendita in uso si va a sceglierlo. */
export async function richiediPuntoVendita(): Promise<{ utente: Utente; puntoVendita: PuntoVendita }> {
  const c = await contesto();
  if (!c.puntoVendita) redirect(PERCORSO_PUNTO_VENDITA);
  return { utente: c.utente, puntoVendita: c.puntoVendita };
}
