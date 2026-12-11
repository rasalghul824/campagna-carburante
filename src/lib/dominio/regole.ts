/**
 * Regole della campagna. Gli stessi valori saranno nel database
 * (Fase 1): un test verificherà che coincidano.
 *
 * Promozione: 5 € ogni 600 litri. Il cliente può riscuotere subito o
 * continuare ad accumulare; quando riscuote riceve 5 € per ogni 600 litri
 * interi e i litri avanzati restano sulla tessera (1.300 L → 10 €, restano 100 L).
 */
export const SOGLIA_LITRI = 600;
export const BONUS_EURO = 5;
/** Litri massimi credibili per un singolo rifornimento di un'auto. */
export const LITRI_MASSIMI_RIGA = 150;
