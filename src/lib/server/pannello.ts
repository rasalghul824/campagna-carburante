import "server-only";
import { cache } from "react";
import { creaClientServer } from "@/lib/server/supabase";
import type { FiltriMovimenti } from "@/lib/dominio/pannello";

/** Letture del pannello del titolare. Passano tutte per le regole del database. */

export type TotalePuntoVendita = {
  id: number;
  nome: string;
  indirizzo: string | null;
  attivo: boolean;
  tessere: number;
  litri: number;
  rifornimenti: number;
  litriOggi: number;
  rifornimentiOggi: number;
  riscossioni: number;
  euro: number;
  daPremiare: number;
};

export async function totaliPuntiVendita(): Promise<TotalePuntoVendita[]> {
  const supabase = await creaClientServer();
  const { data, error } = await supabase.from("totali_punti_vendita").select("*").order("nome");
  if (error) throw new Error(`Lettura totali non riuscita: ${error.message}`);
  return (data ?? []).map((r) => ({
    id: Number(r.id),
    nome: r.nome,
    indirizzo: r.indirizzo,
    attivo: r.attivo,
    tessere: r.tessere,
    litri: Number(r.litri),
    rifornimenti: r.rifornimenti,
    litriOggi: Number(r.litri_oggi),
    rifornimentiOggi: r.rifornimenti_oggi,
    riscossioni: r.riscossioni,
    euro: Number(r.euro),
    daPremiare: r.da_premiare,
  }));
}

export type Persona = {
  id: string;
  nome: string;
  nomeUtente: string;
  ruolo: "titolare" | "dipendente";
  attivo: boolean;
  puntiVendita: number[];
};

export const personale = cache(async function personale(): Promise<Persona[]> {
  const supabase = await creaClientServer();
  const [p, a] = await Promise.all([
    supabase.from("profili").select("id, nome, nome_utente, ruolo, attivo").order("nome"),
    supabase.from("accessi").select("profilo_id, punto_vendita_id"),
  ]);
  if (p.error || a.error) throw new Error(`Lettura personale non riuscita: ${(p.error ?? a.error)?.message}`);
  return (p.data ?? []).map((r) => ({
    id: r.id,
    nome: r.nome,
    nomeUtente: r.nome_utente,
    ruolo: r.ruolo,
    attivo: r.attivo,
    puntiVendita: (a.data ?? []).filter((x) => x.profilo_id === r.id).map((x) => Number(x.punto_vendita_id)),
  }));
});

export type MovimentoPannello = {
  tipo: "rifornimento" | "premio";
  id: number;
  quando: string;
  targa: string;
  puntoVendita: number;
  litri: number;
  euro: number | null;
  autore: string;
  annullato: boolean;
  motivo: string | null;
};

const BLOCCO = 1000;

/**
 * Rifornimenti e premi nel periodo e con i filtri scelti, dal più recente.
 * `limite` righe per tipo (il CSV le chiede tutte, a blocchi da 1000).
 */
export async function movimenti(f: FiltriMovimenti, limite: number): Promise<{ righe: MovimentoPannello[]; troncato: boolean }> {
  const supabase = await creaClientServer();

  async function leggi(tabella: "rifornimenti" | "premi") {
    const colonne =
      tabella === "rifornimenti"
        ? "id, quando:registrato_il, punto_vendita_id, litri, autore:inserito_da, annullato_il, motivo_annullamento, tessere!inner(targa)"
        : "id, quando:dato_il, punto_vendita_id, litri:litri_azzerati, euro, autore:dato_da, annullato_il, motivo_annullamento, tessere!inner(targa)";
    const colonnaData = tabella === "rifornimenti" ? "registrato_il" : "dato_il";
    const righe: Record<string, unknown>[] = [];
    for (let da = 0; da < limite; da += BLOCCO) {
      let q = supabase
        .from(tabella)
        .select(colonne)
        .gte(colonnaData, f.da)
        .lt(colonnaData, f.a)
        .order(colonnaData, { ascending: false })
        .order("id", { ascending: false })
        .range(da, Math.min(da + BLOCCO, limite + 1) - 1);
      if (f.puntoVendita) q = q.eq("punto_vendita_id", f.puntoVendita);
      // La targa è già normalizzata (solo lettere e cifre): non può alterare la ricerca.
      if (f.targa) q = q.ilike("tessere.targa", `%${f.targa}%`);
      const { data, error } = await q;
      if (error) throw new Error(`Lettura ${tabella} non riuscita: ${error.message}`);
      righe.push(...((data ?? []) as unknown as Record<string, unknown>[]));
      if (!data || data.length < BLOCCO) break;
    }
    return righe;
  }

  const [rif, pre] = await Promise.all([leggi("rifornimenti"), leggi("premi")]);
  const troncato = rif.length > limite || pre.length > limite;
  const verso = (tipo: MovimentoPannello["tipo"]) => (r: Record<string, unknown>): MovimentoPannello => ({
    tipo,
    id: Number(r.id),
    quando: String(r.quando),
    targa: (r.tessere as { targa: string }).targa,
    puntoVendita: Number(r.punto_vendita_id),
    litri: Number(r.litri),
    euro: tipo === "premio" ? Number(r.euro) : null,
    autore: String(r.autore),
    annullato: r.annullato_il !== null,
    motivo: (r.motivo_annullamento as string | null) ?? null,
  });
  const righe = [...rif.slice(0, limite).map(verso("rifornimento")), ...pre.slice(0, limite).map(verso("premio"))].sort(
    (a, b) => b.quando.localeCompare(a.quando),
  );
  return { righe, troncato };
}

export type Cliente = {
  id: number;
  puntoVendita: string;
  targa: string;
  attiva: boolean;
  litriTotali: number;
  litriDisponibili: number;
  premiMaturati: number;
  dirittoPremio: boolean;
  riscossioni: number;
  euroRiscossi: number;
  ultimoRifornimento: string | null;
};

/** Tessere, prima chi ha diritto al premio, poi per litri raccolti. */
export async function clienti(
  filtri: { puntoVendita: number | null; soloPremio: boolean; targa: string },
  limite: number,
): Promise<{ righe: Cliente[]; troncato: boolean }> {
  const supabase = await creaClientServer();
  const righe: Cliente[] = [];
  for (let da = 0; da < limite; da += BLOCCO) {
    let q = supabase
      .from("riepilogo_tessere")
      .select("*")
      .order("diritto_premio", { ascending: false })
      .order("litri_disponibili", { ascending: false })
      .order("id")
      .range(da, Math.min(da + BLOCCO, limite + 1) - 1);
    if (filtri.puntoVendita) q = q.eq("punto_vendita_id", filtri.puntoVendita);
    if (filtri.soloPremio) q = q.eq("diritto_premio", true).eq("attiva", true);
    if (filtri.targa) q = q.ilike("targa", `%${filtri.targa}%`);
    const { data, error } = await q;
    if (error) throw new Error(`Lettura clienti non riuscita: ${error.message}`);
    righe.push(
      ...(data ?? []).map((r) => ({
        id: Number(r.id),
        puntoVendita: r.punto_vendita,
        targa: r.targa,
        attiva: r.attiva,
        litriTotali: Number(r.litri_totali),
        litriDisponibili: Number(r.litri_disponibili),
        premiMaturati: r.premi_maturati,
        dirittoPremio: r.diritto_premio,
        riscossioni: r.riscossioni,
        euroRiscossi: Number(r.euro_riscossi),
        ultimoRifornimento: r.ultimo_rifornimento,
      })),
    );
    if (!data || data.length < BLOCCO) break;
  }
  return { righe: righe.slice(0, limite), troncato: righe.length > limite };
}

export type VoceRegistro = { id: number; quando: string; utente: string; azione: string; dettagli: Record<string, unknown> };

export async function registro(limite = 200): Promise<VoceRegistro[]> {
  const supabase = await creaClientServer();
  const { data, error } = await supabase
    .from("registro_attivita")
    .select("id, creato_il, utente_id, azione, dettagli")
    .order("id", { ascending: false })
    .limit(limite);
  if (error) throw new Error(`Lettura registro non riuscita: ${error.message}`);
  return (data ?? []).map((r) => ({
    id: Number(r.id),
    quando: r.creato_il,
    utente: r.utente_id,
    azione: r.azione,
    dettagli: r.dettagli as Record<string, unknown>,
  }));
}
