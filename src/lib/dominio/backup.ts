import { calcolaSaldo } from "./saldo";

/**
 * Controllo di un backup: dal solo contenuto del backup si ricalcola il saldo
 * di ogni tessera e lo si confronta con quello del database in quel momento.
 * Se coincidono, il backup contiene tutto ciò che serve a ricostruire i dati.
 */

export type TabelleBackup = {
  tessere: { id: number; targa: string; punto_vendita_id: number }[];
  rifornimenti: { tessera_id: number; litri: number | string; annullato_il: string | null }[];
  premi: { tessera_id: number; litri_azzerati: number | string; euro: number | string; annullato_il: string | null }[];
};

export type SaldoLive = {
  id: number;
  targa: string;
  punto_vendita: string;
  litri_totali: number | string;
  litri_disponibili: number | string;
  riscossioni: number;
};

export type EsitoConfronto = { tessereControllate: number; differenze: string[]; mancanti: string[] };

export function confrontaBackup(backup: TabelleBackup, live: readonly SaldoLive[]): EsitoConfronto {
  const rifPer = new Map<number, { litri: number; annullato: boolean }[]>();
  for (const r of backup.rifornimenti) {
    const lista = rifPer.get(Number(r.tessera_id)) ?? [];
    lista.push({ litri: Number(r.litri), annullato: r.annullato_il !== null });
    rifPer.set(Number(r.tessera_id), lista);
  }
  const premiPer = new Map<number, { litriAzzerati: number; euro: number; annullato: boolean }[]>();
  for (const p of backup.premi) {
    const lista = premiPer.get(Number(p.tessera_id)) ?? [];
    lista.push({ litriAzzerati: Number(p.litri_azzerati), euro: Number(p.euro), annullato: p.annullato_il !== null });
    premiPer.set(Number(p.tessera_id), lista);
  }

  const nelBackup = new Set(backup.tessere.map((t) => Number(t.id)));
  const differenze: string[] = [];
  const mancanti: string[] = [];
  let tessereControllate = 0;

  for (const t of live) {
    const id = Number(t.id);
    const nome = `${t.targa} (${t.punto_vendita})`;
    if (!nelBackup.has(id)) {
      mancanti.push(nome);
      continue;
    }
    tessereControllate++;
    const s = calcolaSaldo(rifPer.get(id) ?? [], premiPer.get(id) ?? []);
    const attesi = { totali: Number(t.litri_totali), disponibili: Number(t.litri_disponibili), riscossioni: t.riscossioni };
    if (s.litriTotali !== attesi.totali || s.litriDisponibili !== attesi.disponibili || s.riscossioni !== attesi.riscossioni) {
      differenze.push(
        `${nome}: backup ${s.litriTotali} L / ${s.litriDisponibili} L / ${s.riscossioni} premi, database ${attesi.totali} L / ${attesi.disponibili} L / ${attesi.riscossioni} premi`,
      );
    }
  }
  return { tessereControllate, differenze, mancanti };
}
