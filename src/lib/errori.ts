/**
 * Messaggio per il dipendente a partire da un errore del database.
 * I messaggi delle regole (codici 22023) sono scritti in italiano nella
 * migrazione e si mostrano così come sono; gli altri restano generici.
 */
export function messaggioErrore(e: { code?: string; message: string }): string {
  if (e.code === "42501") return "Operazione non permessa per il tuo account o per questo punto vendita.";
  if (e.code === "22023" || e.code === "23514") return e.message.startsWith("new row") ? "Valori non validi." : e.message;
  return `Salvataggio non riuscito (codice ${e.code ?? "sconosciuto"}). Riprova.`;
}
