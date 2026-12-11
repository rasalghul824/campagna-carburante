/** Numeri e date come si scrivono in Italia. */
const fmtLitri = new Intl.NumberFormat("it-IT", { maximumFractionDigits: 2 });
const fmtEuro = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const fmtDataOra = new Intl.DateTimeFormat("it-IT", {
  timeZone: "Europe/Rome",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export const litri = (n: number) => `${fmtLitri.format(n)} L`;
export const euro = (n: number) => fmtEuro.format(n);
export const dataOra = (iso: string) => fmtDataOra.format(new Date(iso));
