import { BONUS_EURO, SOGLIA_LITRI } from "./regole";

/**
 * Saldo di una tessera. Stessa logica della funzione SQL
 * public.calcola_riepilogo (un test verifica che diano lo stesso risultato).
 *
 * Promozione: 5 € ogni 600 litri. Alla riscossione il cliente riceve 5 € per
 * ogni 600 litri interi e i litri avanzati restano (1.300 L → 10 €, restano 100 L).
 * Ogni premio registra i litri che toglie dal saldo (calcolati dal database):
 *   litri disponibili = litri dei rifornimenti validi − litri azzerati dai premi validi
 * Annullare un premio restituisce i suoi litri; annullare un rifornimento toglie i suoi.
 */

export type RifornimentoPerSaldo = { litri: number; annullato: boolean };
export type PremioPerSaldo = { litriAzzerati: number; euro: number; annullato: boolean };

export type Saldo = {
  litriTotali: number;
  /** Litri raccolti e non ancora trasformati in premio. */
  litriDisponibili: number;
  /** Quante volte 600 litri interi: i premi che il cliente può riscuotere ora. */
  premiMaturati: number;
  euroMaturati: number;
  /** Quanto manca ai 600 litri (0 se ha già diritto al premio). */
  litriMancanti: number;
  dirittoPremio: boolean;
  riscossioni: number;
  euroRiscossi: number;
};

/** Somme in centesimi per evitare gli errori dei decimali (0,1 + 0,2 ≠ 0,3). */
const cent = (n: number) => Math.round(n * 100);

export function calcolaSaldo(
  rifornimenti: readonly RifornimentoPerSaldo[],
  premi: readonly PremioPerSaldo[],
): Saldo {
  const sogliaCent = SOGLIA_LITRI * 100;
  const totaleCent = rifornimenti.filter((r) => !r.annullato).reduce((s, r) => s + cent(r.litri), 0);
  const validi = premi.filter((p) => !p.annullato);
  const azzeratiCent = validi.reduce((s, p) => s + cent(p.litriAzzerati), 0);
  const disponibiliCent = Math.max(0, totaleCent - azzeratiCent);
  const premiMaturati = Math.floor(disponibiliCent / sogliaCent);

  return {
    litriTotali: totaleCent / 100,
    litriDisponibili: disponibiliCent / 100,
    premiMaturati,
    euroMaturati: premiMaturati * BONUS_EURO,
    litriMancanti: Math.max(0, sogliaCent - disponibiliCent) / 100,
    dirittoPremio: disponibiliCent >= sogliaCent,
    riscossioni: validi.length,
    euroRiscossi: validi.reduce((s, p) => s + cent(p.euro), 0) / 100,
  };
}

/** Cosa riceve il cliente se riscuote adesso (lo stesso calcolo lo rifà il database). */
export function riscossione(litriDisponibili: number) {
  const quantita = Math.floor(cent(litriDisponibili) / (SOGLIA_LITRI * 100));
  return {
    quantita,
    euro: quantita * BONUS_EURO,
    litriRestanti: (cent(litriDisponibili) - quantita * SOGLIA_LITRI * 100) / 100,
  };
}
