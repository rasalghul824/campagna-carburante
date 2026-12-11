import { normalizzaTarga } from "./targa";

/**
 * Regole pure del pannello del titolare: filtri, giorni italiani, accessi.
 * Testate in tests/unit/pannello.test.ts.
 */

/** Oggi in Italia, come AAAA-MM-GG (il server gira in UTC). */
export function oggiItalia(adesso: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(adesso);
}

function dataValida(valore: unknown): valore is string {
  if (typeof valore !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(valore)) return false;
  const d = new Date(`${valore}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === valore;
}

/** Scarto di Roma da UTC in minuti in un certo istante (60 d'inverno, 120 d'estate). */
function scartoRoma(istante: Date): number {
  const nome = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Rome", timeZoneName: "longOffset" })
    .formatToParts(istante)
    .find((p) => p.type === "timeZoneName")?.value; // es. "GMT+01:00"
  const m = /GMT([+-])(\d{2}):(\d{2})/.exec(nome ?? "");
  return m ? (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 0;
}

/** Istante (ISO, UTC) in cui comincia un giorno italiano, ora legale compresa. */
export function inizioGiornoItalia(giorno: string): string {
  const mezzanotteUtc = new Date(`${giorno}T00:00:00Z`);
  const scarto = scartoRoma(new Date(mezzanotteUtc.getTime() - 12 * 3600_000));
  return new Date(mezzanotteUtc.getTime() - scarto * 60_000).toISOString();
}

function giornoDopo(giorno: string): string {
  const d = new Date(`${giorno}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

export type FiltriMovimenti = {
  puntoVendita: number | null;
  dal: string;
  al: string;
  targa: string;
  /** Intervallo di istanti da usare nella query: [da, a). */
  da: string;
  a: string;
};

/**
 * Filtri dell'elenco movimenti a partire dall'indirizzo (?pv=&dal=&al=&targa=).
 * Valori non validi vengono ignorati; senza date: oggi. Al massimo 366 giorni.
 */
export function leggiFiltriMovimenti(p: Record<string, string | string[] | undefined>, oggi = oggiItalia()): FiltriMovimenti {
  const uno = (k: string) => (Array.isArray(p[k]) ? p[k][0] : p[k]);
  const pv = uno("pv");
  const puntoVendita = pv && /^[1-9]\d{0,14}$/.test(pv) ? Number(pv) : null;
  let dal = dataValida(uno("dal")) ? (uno("dal") as string) : oggi;
  let al = dataValida(uno("al")) ? (uno("al") as string) : dal;
  if (al < dal) [dal, al] = [al, dal];
  const giorni = (Date.parse(al) - Date.parse(dal)) / 86_400_000;
  if (giorni > 366) dal = new Date(Date.parse(al) - 366 * 86_400_000).toISOString().slice(0, 10);
  const targa = normalizzaTarga(String(uno("targa") ?? "")).slice(0, 10);
  return { puntoVendita, dal, al, targa, da: inizioGiornoItalia(dal), a: inizioGiornoItalia(giornoDopo(al)) };
}

/** Filtri dell'elenco clienti (?pv=&solo=premio&targa=). */
export function leggiFiltriClienti(p: Record<string, string | string[] | undefined>) {
  const uno = (k: string) => (Array.isArray(p[k]) ? p[k][0] : p[k]);
  const pv = uno("pv");
  return {
    puntoVendita: pv && /^[1-9]\d{0,14}$/.test(pv) ? Number(pv) : null,
    soloPremio: uno("solo") === "premio",
    targa: normalizzaTarga(String(uno("targa") ?? "")).slice(0, 10),
  };
}

/** Cosa cambiare negli accessi di un dipendente per arrivare a quelli scelti. */
export function differenzaAccessi(attuali: readonly number[], scelti: readonly number[]) {
  const a = new Set(attuali);
  const s = new Set(scelti);
  return { aggiungi: [...s].filter((x) => !a.has(x)), togli: [...a].filter((x) => !s.has(x)) };
}

/** Nomi leggibili delle azioni del registro. */
const AZIONI: Record<string, string> = {
  accesso: "Accesso",
  uscita: "Uscita",
  cambio_password: "Cambio password",
  tessera_creata: "Nuova tessera",
  tessera_modificata: "Tessera modificata",
  premio_dato: "Premio riscosso",
  annulla_rifornimento: "Rifornimento annullato",
  annulla_premio: "Premio annullato",
  punto_vendita_creato: "Punto vendita creato",
  punto_vendita_modificato: "Punto vendita modificato",
  accesso_dato: "Accesso a punto vendita dato",
  accesso_tolto: "Accesso a punto vendita tolto",
  profilo_creato: "Profilo creato",
  profilo_modificato: "Profilo modificato",
  password_reimpostata: "Password reimpostata",
};
export const nomeAzione = (azione: string) => AZIONI[azione] ?? azione;
