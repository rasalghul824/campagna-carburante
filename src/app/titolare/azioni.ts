"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { differenzaAccessi } from "@/lib/dominio/pannello";
import { emailDaNomeUtente, schemaNuovoUtente } from "@/lib/validazione";
import { messaggioErrore } from "@/lib/errori";
import { clientAmministratore, passwordProvvisoria } from "@/lib/server/admin";
import { creaClientServer } from "@/lib/server/supabase";
import { richiediTitolare } from "@/lib/server/utente";
import { registraAttivita } from "@/lib/server/registro";

/**
 * Azioni del pannello. Ognuna comincia con richiediTitolare(); poi il database
 * ricontrolla con le sue regole (punti vendita, accessi e profili li modifica
 * solo il titolare, e ogni modifica finisce nel registro da sola).
 * La chiave segreta serve solo a creare account e reimpostare password.
 */

export type Stato = { errore: string | null; fatto: string | null };

const idNumero = z.coerce.number().int().positive();
const idUtente = z.uuid();
const testo = (max: number) => z.string().trim().max(max);

function fallito(contesto: string, e: { code?: string; message: string }): Stato {
  console.error(`[pannello] ${contesto}: ${e.code ?? "-"} ${e.message}`);
  if (e.code === "23505") return { errore: "Esiste già (nome ripetuto).", fatto: null };
  return { errore: messaggioErrore(e), fatto: null };
}

// ---------- Punti vendita ----------

export async function creaPuntoVendita(_p: Stato, form: FormData): Promise<Stato> {
  await richiediTitolare();
  const nome = testo(80).min(2, "Nome troppo corto").safeParse(form.get("nome"));
  const indirizzo = testo(200).safeParse(form.get("indirizzo") ?? "");
  if (!nome.success) return { errore: nome.error.issues[0].message, fatto: null };
  const supabase = await creaClientServer();
  const { error } = await supabase
    .from("punti_vendita")
    .insert({ nome: nome.data, indirizzo: indirizzo.success && indirizzo.data ? indirizzo.data : null });
  if (error) return fallito("creazione punto vendita", error);
  refresh();
  return { errore: null, fatto: `Punto vendita «${nome.data}» creato.` };
}

export async function modificaPuntoVendita(_p: Stato, form: FormData): Promise<Stato> {
  await richiediTitolare();
  const id = idNumero.safeParse(form.get("id"));
  const nome = testo(80).min(2, "Nome troppo corto").safeParse(form.get("nome"));
  const indirizzo = testo(200).safeParse(form.get("indirizzo") ?? "");
  if (!id.success) return { errore: "Richiesta non valida", fatto: null };
  if (!nome.success) return { errore: nome.error.issues[0].message, fatto: null };
  const supabase = await creaClientServer();
  const { error } = await supabase
    .from("punti_vendita")
    .update({ nome: nome.data, indirizzo: indirizzo.success && indirizzo.data ? indirizzo.data : null })
    .eq("id", id.data);
  if (error) return fallito("modifica punto vendita", error);
  refresh();
  return { errore: null, fatto: "Salvato." };
}

export async function attivaPuntoVendita(_p: Stato, form: FormData): Promise<Stato> {
  await richiediTitolare();
  const id = idNumero.safeParse(form.get("id"));
  if (!id.success) return { errore: "Richiesta non valida", fatto: null };
  const attivo = form.get("attivo") === "si";
  const supabase = await creaClientServer();
  const { error } = await supabase.from("punti_vendita").update({ attivo }).eq("id", id.data);
  if (error) return fallito("attivazione punto vendita", error);
  refresh();
  return { errore: null, fatto: attivo ? "Riattivato." : "Disattivato." };
}

// ---------- Personale ----------

export type StatoCredenziali = Stato & { credenziali: { nomeUtente: string; password: string } | null };

/** Crea un dipendente con i suoi punti vendita. La password provvisoria si vede una volta sola. */
export async function creaDipendente(_p: StatoCredenziali, form: FormData): Promise<StatoCredenziali> {
  await richiediTitolare();
  const dati = schemaNuovoUtente.safeParse({ nomeUtente: form.get("nomeUtente"), nome: form.get("nome"), ruolo: "dipendente" });
  if (!dati.success) return { errore: dati.error.issues[0].message, fatto: null, credenziali: null };
  const punti = z.array(idNumero).max(50).safeParse(form.getAll("pv"));
  if (!punti.success) return { errore: "Punti vendita non validi", fatto: null, credenziali: null };

  let admin;
  try {
    admin = clientAmministratore();
  } catch (e) {
    console.error(`[pannello] ${(e as Error).message}`);
    return { errore: "Manca la chiave segreta di Supabase sul server: vedi docs/PUBBLICAZIONE.md.", fatto: null, credenziali: null };
  }
  const password = passwordProvvisoria();
  const { data: creato, error: erroreAuth } = await admin.auth.admin.createUser({
    email: emailDaNomeUtente(dati.data.nomeUtente),
    password,
    email_confirm: true,
  });
  if (erroreAuth || !creato.user) {
    const esiste = /already|exists|registered/i.test(erroreAuth?.message ?? "");
    if (!esiste) console.error(`[pannello] creazione account: ${erroreAuth?.code} ${erroreAuth?.message}`);
    return {
      errore: esiste ? `Il nome utente «${dati.data.nomeUtente}» esiste già.` : "Account non creato. Riprova.",
      fatto: null,
      credenziali: null,
    };
  }
  const { error: erroreProfilo } = await admin
    .from("profili")
    .insert({ id: creato.user.id, nome: dati.data.nome, nome_utente: dati.data.nomeUtente, ruolo: "dipendente" });
  if (erroreProfilo) {
    await admin.auth.admin.deleteUser(creato.user.id); // niente account a metà
    return { ...fallito("creazione profilo", erroreProfilo), credenziali: null };
  }

  // Gli accessi li dà il titolare con la sua sessione: valgono le regole e finiscono nel registro.
  const credenziali = { nomeUtente: dati.data.nomeUtente, password };
  await registraAttivita("profilo_creato", { profilo_id: creato.user.id, nome: dati.data.nome, nome_utente: dati.data.nomeUtente });
  if (punti.data.length) {
    const supabase = await creaClientServer();
    const { error } = await supabase
      .from("accessi")
      .insert(punti.data.map((pv) => ({ profilo_id: creato.user.id, punto_vendita_id: pv })));
    if (error) return { ...fallito("accessi del nuovo dipendente", error), credenziali };
  }
  refresh();
  return { errore: null, fatto: `Account di ${dati.data.nome} creato.`, credenziali };
}

/** Salva i punti vendita in cui lavora un dipendente (aggiunge e toglie solo le differenze). */
export async function salvaAccessi(_p: Stato, form: FormData): Promise<Stato> {
  await richiediTitolare();
  const id = idUtente.safeParse(form.get("id"));
  const scelti = z.array(idNumero).max(50).safeParse(form.getAll("pv"));
  if (!id.success || !scelti.success) return { errore: "Richiesta non valida", fatto: null };
  const supabase = await creaClientServer();
  const { data: attuali, error: e1 } = await supabase.from("accessi").select("punto_vendita_id").eq("profilo_id", id.data);
  if (e1) return fallito("lettura accessi", e1);
  const { aggiungi, togli } = differenzaAccessi((attuali ?? []).map((a) => Number(a.punto_vendita_id)), scelti.data);
  if (aggiungi.length) {
    const { error } = await supabase.from("accessi").insert(aggiungi.map((pv) => ({ profilo_id: id.data, punto_vendita_id: pv })));
    if (error) return fallito("aggiunta accessi", error);
  }
  if (togli.length) {
    const { error } = await supabase.from("accessi").delete().eq("profilo_id", id.data).in("punto_vendita_id", togli);
    if (error) return fallito("rimozione accessi", error);
  }
  refresh();
  return { errore: null, fatto: aggiungi.length || togli.length ? "Punti vendita salvati." : "Nessuna modifica." };
}

export async function attivaPersona(_p: Stato, form: FormData): Promise<Stato> {
  const titolare = await richiediTitolare();
  const id = idUtente.safeParse(form.get("id"));
  if (!id.success) return { errore: "Richiesta non valida", fatto: null };
  if (id.data === titolare.id) return { errore: "Non puoi disattivare il tuo account", fatto: null };
  const attivo = form.get("attivo") === "si";
  const supabase = await creaClientServer();
  const { data, error } = await supabase.from("profili").update({ attivo }).eq("id", id.data).select("id");
  if (error) return fallito("attivazione profilo", error);
  if (!data?.length) return { errore: "Profilo non trovato", fatto: null };
  refresh();
  return { errore: null, fatto: attivo ? "Riattivato." : "Disattivato: non può più accedere." };
}

/** Nuova password provvisoria per un dipendente che l'ha dimenticata (non per il titolare). */
export async function nuovaPassword(_p: StatoCredenziali, form: FormData): Promise<StatoCredenziali> {
  await richiediTitolare();
  const id = idUtente.safeParse(form.get("id"));
  if (!id.success) return { errore: "Richiesta non valida", fatto: null, credenziali: null };
  const supabase = await creaClientServer();
  const { data: profilo } = await supabase.from("profili").select("nome_utente, ruolo").eq("id", id.data).maybeSingle();
  if (!profilo) return { errore: "Profilo non trovato", fatto: null, credenziali: null };
  if (profilo.ruolo !== "dipendente") {
    return { errore: "La tua password si cambia da «Cambia password».", fatto: null, credenziali: null };
  }
  let admin;
  try {
    admin = clientAmministratore();
  } catch {
    return { errore: "Manca la chiave segreta di Supabase sul server.", fatto: null, credenziali: null };
  }
  const password = passwordProvvisoria();
  const { error } = await admin.auth.admin.updateUserById(id.data, { password });
  if (error) {
    console.error(`[pannello] nuova password: ${error.code} ${error.message}`);
    return { errore: "Password non cambiata. Riprova.", fatto: null, credenziali: null };
  }
  await registraAttivita("password_reimpostata", { profilo_id: id.data, nome_utente: profilo.nome_utente });
  return { errore: null, fatto: "Nuova password creata.", credenziali: { nomeUtente: profilo.nome_utente, password } };
}

// ---------- Correzioni ----------

/** Annulla un rifornimento o un premio, con motivo (il database lo permette solo al titolare). */
export async function annullaMovimento(_p: Stato, form: FormData): Promise<Stato> {
  await richiediTitolare();
  const id = idNumero.safeParse(form.get("id"));
  const tipo = z.enum(["rifornimento", "premio"]).safeParse(form.get("tipo"));
  const motivo = testo(200).min(3, "Scrivi il motivo (almeno 3 caratteri)").safeParse(form.get("motivo"));
  if (!id.success || !tipo.success) return { errore: "Richiesta non valida", fatto: null };
  if (!motivo.success) return { errore: motivo.error.issues[0].message, fatto: null };
  const supabase = await creaClientServer();
  const { error } = await supabase.rpc(tipo.data === "rifornimento" ? "annulla_rifornimento" : "annulla_premio", {
    p_id: id.data,
    p_motivo: motivo.data,
  });
  if (error) return fallito("annullamento", error);
  refresh();
  return { errore: null, fatto: "Annullato." };
}
