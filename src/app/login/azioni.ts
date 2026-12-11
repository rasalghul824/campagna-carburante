"use server";

import { redirect } from "next/navigation";
import { destinazioneSicura } from "@/lib/instradamento";
import { emailDaNomeUtente, schemaAccesso } from "@/lib/validazione";
import { creaClientServer } from "@/lib/server/supabase";
import { statoAccesso, utenteCorrente } from "@/lib/server/utente";
import { cancellaAttivita, segnaAttivita } from "@/lib/server/attivita";
import { cancellaPuntoVendita } from "@/lib/server/punto-vendita";
import { registraAttivita } from "@/lib/server/registro";

export type StatoAccesso = { errore: string | null };

// Messaggio unico: non rivela se il nome utente esiste o se è sbagliata la password.
const CREDENZIALI_ERRATE = "Nome utente o password non corretti.";

export async function accedi(_prec: StatoAccesso, form: FormData): Promise<StatoAccesso> {
  const dati = schemaAccesso.safeParse({
    nomeUtente: form.get("nomeUtente"),
    password: form.get("password"),
  });
  if (!dati.success) return { errore: CREDENZIALI_ERRATE };

  const supabase = await creaClientServer();
  const { error } = await supabase.auth.signInWithPassword({
    email: emailDaNomeUtente(dati.data.nomeUtente),
    password: dati.data.password,
  });
  if (error) {
    // Supabase limita già i tentativi ripetuti; qui diamo solo il messaggio.
    return { errore: error.status === 429 ? "Troppi tentativi. Riprova tra qualche minuto." : CREDENZIALI_ERRATE };
  }

  // Prima l'attività (sessione appena aperta), poi lo stato che la controlla.
  await segnaAttivita();
  const accesso = await statoAccesso();
  if (accesso.stato !== "ok") {
    await supabase.auth.signOut();
    return { errore: "Questo account non è abilitato. Rivolgiti al titolare." };
  }

  await registraAttivita("accesso");
  redirect(destinazioneSicura(form.get("da")));
}

export async function esci() {
  const supabase = await creaClientServer();
  const utente = await utenteCorrente();
  if (utente) await registraAttivita("uscita");
  await supabase.auth.signOut();
  await cancellaAttivita();
  await cancellaPuntoVendita();
  redirect("/login");
}
