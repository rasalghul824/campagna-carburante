/**
 * Ripristino da backup: genera lo script SQL da incollare nell'SQL Editor di un
 * progetto Supabase NUOVO (migrazioni già eseguite, account già ricreati con
 * gli stessi id da `npm run ripristina`).
 *
 * I dati sono inseriti così come sono nel backup (date, autori, annullamenti):
 * per questo, solo durante il ripristino, i controlli automatici delle tabelle
 * vengono sospesi e poi riattivati. Tutto avviene in una transazione: o va a
 * buon fine per intero o non cambia nulla.
 */

/** In quest'ordine: ogni tabella dopo quelle a cui fa riferimento. */
export const TABELLE_RIPRISTINO = [
  "profili",
  "punti_vendita",
  "accessi",
  "tessere",
  "rifornimenti",
  "premi",
  "registro_attivita",
] as const;
export type Tabella = (typeof TABELLE_RIPRISTINO)[number];
export type DatiRipristino = Record<Tabella, Record<string, unknown>[]>;

/** Tabelle con numero progressivo automatico (gli altri hanno chiavi proprie). */
export const CON_IDENTITY: ReadonlySet<Tabella> = new Set(["punti_vendita", "tessere", "rifornimenti", "premi", "registro_attivita"]);

/** Ordine stabile delle righe nel backup. */
export const ORDINE: Record<Tabella, string> = {
  profili: "id",
  punti_vendita: "id",
  accessi: "profilo_id, punto_vendita_id",
  tessere: "id",
  rifornimenti: "id",
  premi: "id",
  registro_attivita: "id",
};

function etichettaSicura(testo: string): string {
  for (let i = 0; ; i++) {
    const tag = `$ripristino${i}$`;
    if (!testo.includes(tag)) return tag;
  }
}

export function sqlRipristino(dati: DatiRipristino): string {
  const righe: string[] = [
    "-- Ripristino da backup della Campagna Carburante. Da eseguire su un database con le migrazioni applicate e senza dati.",
    "begin;",
    "",
    "do $$ begin",
    "  if exists (select 1 from public.punti_vendita) or exists (select 1 from public.tessere) then",
    "    raise exception 'Il database non è vuoto: il ripristino va fatto su un progetto nuovo';",
    "  end if;",
    "end $$;",
    "",
  ];
  for (const t of TABELLE_RIPRISTINO) righe.push(`alter table public.${t} disable trigger user;`);
  righe.push("");

  for (const t of TABELLE_RIPRISTINO) {
    const json = JSON.stringify(dati[t] ?? []);
    const tag = etichettaSicura(json);
    righe.push(
      `insert into public.${t}${CON_IDENTITY.has(t) ? " overriding system value" : ""}`,
      `select * from jsonb_populate_recordset(null::public.${t}, ${tag}${json}${tag}::jsonb);`,
      "",
    );
  }

  for (const t of TABELLE_RIPRISTINO) righe.push(`alter table public.${t} enable trigger user;`);
  righe.push("");
  // I prossimi numeri progressivi ripartono dopo l'ultimo ripristinato.
  for (const t of TABELLE_RIPRISTINO) {
    if (CON_IDENTITY.has(t)) {
      righe.push(
        `select setval(pg_get_serial_sequence('public.${t}', 'id'), coalesce((select max(id) from public.${t}), 0) + 1, false);`,
      );
    }
  }
  righe.push("", "commit;", "");
  return righe.join("\n");
}
