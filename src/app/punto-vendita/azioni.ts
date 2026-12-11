"use server";

import { redirect } from "next/navigation";
import { leggiIdPuntoVendita } from "@/lib/validazione";
import { puntiVenditaAmmessi, richiediUtente } from "@/lib/server/utente";
import { salvaPuntoVendita } from "@/lib/server/punto-vendita";

/** Sceglie il punto vendita di oggi: solo tra quelli che il database concede. */
export async function scegliPuntoVendita(form: FormData) {
  await richiediUtente();
  const id = leggiIdPuntoVendita(form.get("id"));
  const ammessi = await puntiVenditaAmmessi();
  if (id === null || !ammessi.some((p) => p.id === id)) redirect("/punto-vendita");
  await salvaPuntoVendita(id);
  redirect("/");
}
