/**
 * Crea un account per il titolare o per un dipendente, dal computer del titolare.
 *
 *   npm run crea-utente -- --nome-utente mario.rossi --nome "Mario Rossi" --ruolo dipendente --punto-vendita "Roma Rutuli"
 *
 * --punto-vendita si può ripetere; se il punto vendita non esiste viene creato.
 * Usa la chiave SEGRETA di Supabase (SUPABASE_SECRET_KEY in .env.local).
 * Stampa una password provvisoria da consegnare di persona.
 * Dalla Fase 4 le stesse cose si fanno dal pannello del titolare.
 */
import { randomBytes } from "node:crypto";
import { parseArgs } from "node:util";
import { createClient } from "@supabase/supabase-js";
import { emailDaNomeUtente, schemaNuovoUtente } from "../src/lib/validazione";

function esci(messaggio: string): never {
  console.error(`\n✗ ${messaggio}\n`);
  process.exit(1);
}

const { values } = parseArgs({
  options: {
    "nome-utente": { type: "string" },
    nome: { type: "string" },
    ruolo: { type: "string", default: "dipendente" },
    "punto-vendita": { type: "string", multiple: true, default: [] },
  },
});

const dati = schemaNuovoUtente.safeParse({ nomeUtente: values["nome-utente"], nome: values.nome, ruolo: values.ruolo });
if (!dati.success) esci(dati.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("\n  "));
const puntiVendita = (values["punto-vendita"] ?? []).map((p) => p.trim()).filter(Boolean);

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const chiaveSegreta = process.env.SUPABASE_SECRET_KEY;
if (!url || !chiaveSegreta) esci("Mancano NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SECRET_KEY in .env.local");

const supabase = createClient(url, chiaveSegreta, { auth: { autoRefreshToken: false, persistSession: false } });

const password = randomBytes(12).toString("base64url"); // 16 caratteri casuali

const { data: creato, error: erroreAuth } = await supabase.auth.admin.createUser({
  email: emailDaNomeUtente(dati.data.nomeUtente),
  password,
  email_confirm: true,
});
if (erroreAuth || !creato.user) {
  esci(
    /already|exists|registered/i.test(erroreAuth?.message ?? "")
      ? `Il nome utente "${dati.data.nomeUtente}" esiste già`
      : `Account non creato: ${erroreAuth?.message ?? "errore sconosciuto"}`,
  );
}

const { error: erroreProfilo } = await supabase
  .from("profili")
  .insert({ id: creato.user.id, nome: dati.data.nome, nome_utente: dati.data.nomeUtente, ruolo: dati.data.ruolo });

if (erroreProfilo) {
  // Niente account a metà: se il profilo non si crea, si toglie anche l'account.
  await supabase.auth.admin.deleteUser(creato.user.id);
  esci(`Profilo non creato, account annullato: ${erroreProfilo.message}`);
}

const assegnati: string[] = [];
for (const nome of puntiVendita) {
  let { data: pv } = await supabase.from("punti_vendita").select("id, nome").eq("nome", nome).maybeSingle();
  if (!pv) {
    const r = await supabase.from("punti_vendita").insert({ nome }).select("id, nome").single();
    if (r.error) esci(`Punto vendita "${nome}" non creato: ${r.error.message}`);
    pv = r.data;
    console.log(`  + punto vendita creato: ${nome}`);
  }
  const { error } = await supabase.from("accessi").insert({ profilo_id: creato.user.id, punto_vendita_id: pv.id });
  if (error) esci(`Accesso a "${nome}" non dato: ${error.message}`);
  assegnati.push(pv.nome);
}

console.log(`
✓ Account creato
  Nome:          ${dati.data.nome}
  Nome utente:   ${dati.data.nomeUtente}
  Ruolo:         ${dati.data.ruolo}
  Punti vendita: ${dati.data.ruolo === "titolare" ? "tutti" : assegnati.join(", ") || "nessuno (assegnali dal pannello)"}
  Password provvisoria: ${password}

Consegnala di persona e falla cambiare al primo accesso (Cambia password).
`);
