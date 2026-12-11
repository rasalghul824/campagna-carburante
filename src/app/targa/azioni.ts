"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { controllaTarga } from "@/lib/dominio/targa";
import { schemaLitri } from "@/lib/dominio/litri";
import { creaClientServer } from "@/lib/server/supabase";
import { contesto } from "@/lib/server/utente";
import { messaggioErrore } from "@/lib/errori";

export type StatoSalvataggio = { errore: string | null; salvato: { litri: number; nuova: boolean } | null };

/**
 * Targa + litri: un'unica chiamata al database (registra_rifornimento) che crea
 * la tessera se manca. Il codice d'invio arriva dal telefono: lo stesso invio
 * ripetuto non crea un secondo rifornimento.
 */
export async function salvaRifornimento(_prec: StatoSalvataggio, form: FormData): Promise<StatoSalvataggio> {
  const { puntoVendita } = await contesto();
  if (!puntoVendita) return { errore: "Scegli prima il punto vendita.", salvato: null };

  const targa = controllaTarga(String(form.get("targa") ?? ""));
  if (!targa.valida) return { errore: targa.errore, salvato: null };
  const litri = schemaLitri.safeParse(form.get("litri"));
  if (!litri.success) return { errore: litri.error.issues[0]?.message ?? "Litri non validi", salvato: null };
  const chiave = z.uuid().safeParse(form.get("chiave"));
  if (!chiave.success) return { errore: "Ricarica la pagina e riprova.", salvato: null };

  const supabase = await creaClientServer();
  const { data, error } = await supabase.rpc("registra_rifornimento", {
    p_punto_vendita: puntoVendita.id,
    p_targa: targa.targa,
    p_litri: litri.data,
    p_chiave: chiave.data,
  });
  if (error) {
    console.error(`[rifornimento] ${error.code} ${error.message}`);
    return { errore: messaggioErrore(error), salvato: null };
  }
  const riga = Array.isArray(data) ? data[0] : data;
  refresh();
  return { errore: null, salvato: { litri: litri.data, nuova: Boolean(riga?.tessera_nuova) } };
}

export type StatoPremio = { errore: string | null; dato: { euro: number; quantita: number } | null };

/** Riscossione: quanti premi ed euro lo decide il database. */
export async function riscuotiPremio(_prec: StatoPremio, form: FormData): Promise<StatoPremio> {
  const { puntoVendita } = await contesto();
  if (!puntoVendita) return { errore: "Scegli prima il punto vendita.", dato: null };
  const id = z.coerce.number().int().positive().safeParse(form.get("tesseraId"));
  if (!id.success) return { errore: "Tessera non valida.", dato: null };

  const supabase = await creaClientServer();
  const { data, error } = await supabase.rpc("registra_premio", { p_tessera_id: id.data });
  if (error) {
    console.error(`[premio] ${error.code} ${error.message}`);
    return { errore: messaggioErrore(error), dato: null };
  }
  const riga = Array.isArray(data) ? data[0] : data;
  refresh();
  return { errore: null, dato: { euro: Number(riga?.euro ?? 0), quantita: Number(riga?.quantita ?? 0) } };
}
