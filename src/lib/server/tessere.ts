import "server-only";
import { creaClientServer } from "@/lib/server/supabase";

export type Riepilogo = {
  id: number;
  targa: string;
  attiva: boolean;
  litriTotali: number;
  litriDisponibili: number;
  premiMaturati: number;
  euroMaturati: number;
  litriMancanti: number;
  dirittoPremio: boolean;
  riscossioni: number;
  euroRiscossi: number;
};

export type Movimento =
  | { tipo: "rifornimento"; id: number; quando: string; litri: number; annullato: boolean; mio: boolean }
  | { tipo: "premio"; id: number; quando: string; euro: number; litri: number; annullato: boolean; mio: boolean };

/**
 * Tessera di una targa in un punto vendita, con gli ultimi movimenti.
 * Tutte le letture partono insieme e passano per le regole del database.
 * null se in questo punto vendita la targa non ha ancora una tessera.
 */
export async function leggiTessera(
  puntoVendita: number,
  targa: string,
  utenteId: string,
): Promise<{ riepilogo: Riepilogo; movimenti: Movimento[] } | null> {
  const supabase = await creaClientServer();
  const [riep, rif, pre] = await Promise.all([
    supabase.from("riepilogo_tessere").select("*").eq("punto_vendita_id", puntoVendita).eq("targa", targa).maybeSingle(),
    supabase
      .from("rifornimenti")
      .select("id, litri, registrato_il, inserito_da, annullato_il, tessere!inner(targa)")
      .eq("punto_vendita_id", puntoVendita)
      .eq("tessere.targa", targa)
      .order("registrato_il", { ascending: false })
      .limit(10),
    supabase
      .from("premi")
      .select("id, euro, litri_azzerati, dato_il, dato_da, annullato_il, tessere!inner(targa)")
      .eq("punto_vendita_id", puntoVendita)
      .eq("tessere.targa", targa)
      .order("dato_il", { ascending: false })
      .limit(5),
  ]);
  for (const r of [riep, rif, pre]) if (r.error) throw new Error(`Lettura tessera non riuscita: ${r.error.message}`);
  const d = riep.data;
  if (!d) return null;

  const movimenti: Movimento[] = [
    ...(rif.data ?? []).map((r) => ({
      tipo: "rifornimento" as const,
      id: Number(r.id),
      quando: r.registrato_il,
      litri: Number(r.litri),
      annullato: r.annullato_il !== null,
      mio: r.inserito_da === utenteId,
    })),
    ...(pre.data ?? []).map((p) => ({
      tipo: "premio" as const,
      id: Number(p.id),
      quando: p.dato_il,
      euro: Number(p.euro),
      litri: Number(p.litri_azzerati),
      annullato: p.annullato_il !== null,
      mio: p.dato_da === utenteId,
    })),
  ].sort((a, b) => b.quando.localeCompare(a.quando));

  return {
    riepilogo: {
      id: Number(d.id),
      targa: d.targa,
      attiva: d.attiva,
      litriTotali: Number(d.litri_totali),
      litriDisponibili: Number(d.litri_disponibili),
      premiMaturati: d.premi_maturati,
      euroMaturati: Number(d.euro_maturati),
      litriMancanti: Number(d.litri_mancanti),
      dirittoPremio: d.diritto_premio,
      riscossioni: d.riscossioni,
      euroRiscossi: Number(d.euro_riscossi),
    },
    movimenti,
  };
}
