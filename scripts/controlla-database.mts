/**
 * Controlla che sul database Supabase siano applicate tutte le migrazioni.
 *
 *   npm run controlla-database
 *
 * Usa la chiave segreta di .env.local e non modifica nulla: fa solo letture
 * e chiamate che vengono rifiutate prima di scrivere.
 */
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const chiave = process.env.SUPABASE_SECRET_KEY;
if (!url || !chiave) {
  console.error("\n✗ Servono NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SECRET_KEY in .env.local\n");
  process.exit(1);
}

const db = createClient(url, chiave, { auth: { autoRefreshToken: false, persistSession: false } });
let errori = 0;
const ok = (m: string) => console.log(`  ✓ ${m}`);
const ko = (m: string, rimedio: string) => {
  console.log(`  ✗ ${m}\n    → ${rimedio}`);
  errori++;
};
const esegui = (file: string) => `esegui supabase/migrations/${file} nell'SQL Editor di Supabase`;

type Err = { code?: string; message: string } | null;
const nonTrovata = (e: Err) =>
  !!e && (e.code === "PGRST202" || e.code === "42883" || e.code === "PGRST205" || e.code === "42P01" || /could not find|does not exist/i.test(e.message));

console.log("\nControllo database\n");

// 0001 · schema iniziale
{
  const tabelle = ["profili", "registro_attivita", "punti_vendita", "accessi", "tessere", "rifornimenti", "premi", "riepilogo_tessere"];
  const mancanti: string[] = [];
  for (const t of tabelle) {
    const { error } = await db.from(t).select("*").limit(1);
    if (nonTrovata(error)) mancanti.push(t);
    else if (error) ko(`${t}: ${error.message}`, "controlla URL e chiave segreta in .env.local");
  }
  const { data: soglia, error: e1 } = await db.rpc("soglia_litri");
  const { error: e2 } = await db.rpc("registra_rifornimento", { p_punto_vendita: 0, p_targa: "XX000XX", p_litri: 1, p_chiave: null });
  const { error: e3 } = await db.rpc("registra_premio", { p_tessera_id: 0 });
  if (mancanti.length || nonTrovata(e1) || nonTrovata(e2) || nonTrovata(e3))
    ko(`Schema iniziale incompleto${mancanti.length ? ` (mancano: ${mancanti.join(", ")})` : ""}`, esegui("20261211000001_schema_iniziale.sql"));
  else if (Number(soglia) !== 600) ko(`Soglia a ${soglia} litri invece di 600`, "controlla la migrazione applicata");
  else ok("0001 schema iniziale (punti vendita, tessere, rifornimenti, premi: 5 € ogni 600 L)");
}

// 0002 · totali per punto vendita (pannello del titolare)
{
  const { error } = await db.from("totali_punti_vendita").select("id, litri_oggi, da_premiare").limit(1);
  if (nonTrovata(error)) ko("Vista dei totali per punto vendita assente", esegui("20261211000002_totali_punti_vendita.sql"));
  else if (error) ko(`totali_punti_vendita: ${error.message}`, "riprova");
  else ok("0002 totali per punto vendita");
}

// Registrazioni pubbliche: devono essere chiuse (gli account li crea solo il titolare).
{
  const r = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: chiave } }).catch(() => null);
  const impostazioni = r?.ok ? ((await r.json()) as { disable_signup?: boolean }) : null;
  if (!impostazioni) console.log("  · Impossibile leggere le impostazioni di accesso di Supabase");
  else if (impostazioni.disable_signup) ok("Registrazioni pubbliche chiuse");
  else
    ko(
      "Registrazioni pubbliche aperte: chiunque può creare un account",
      "Supabase → Authentication → Sign In / Providers → disattiva «Allow new users to sign up» → Save",
    );
}

// Account e punti vendita (informativo)
{
  const { data: profili } = await db.from("profili").select("ruolo, attivo");
  const { count } = await db.from("punti_vendita").select("*", { count: "exact", head: true });
  if (profili) {
    const titolari = profili.filter((p) => p.ruolo === "titolare" && p.attivo).length;
    const dipendenti = profili.filter((p) => p.ruolo === "dipendente" && p.attivo).length;
    console.log(`  · ${titolari} titolare/i, ${dipendenti} dipendente/i attivi, ${count ?? 0} punti vendita`);
  }
}

console.log(errori ? `\n${errori} problema/i da sistemare.\n` : "\nDatabase a posto.\n");
process.exit(errori ? 1 : 0);
