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
    if (error.status === 429) return { errore: "Troppi tentativi. Riprova tra qualche minuto." };
    if (error.code === "invalid_credentials") return { errore: CREDENZIALI_ERRATE };
    // Qualsiasi altro errore è un problema del server o della configurazione
    // (es. chiavi di Supabase sbagliate su Netlify): finisce nei registri, mai la password.
    console.error(`[accesso] Supabase ha rifiutato l'accesso: ${error.status ?? "-"} ${error.code ?? "-"} ${error.message}`);
    return { errore: `Accesso non riuscito per un problema del server (${error.code ?? error.status ?? "sconosciuto"}). Avvisa il titolare.` };
  }

  // Prima l'attività (sessione appena aperta), poi lo stato che la controlla.
  await segnaAttivita();
  const accesso = await statoAccesso();
  if (accesso.stato !== "ok") {
    console.error(`[accesso] password giusta ma accesso negato: stato "${accesso.stato}"`);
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
