"use client";

import { useActionState, useState } from "react";
import {
  annullaMovimento,
  attivaPersona,
  attivaPuntoVendita,
  creaDipendente,
  creaPuntoVendita,
  modificaPuntoVendita,
  nuovaPassword,
  salvaAccessi,
  type Stato,
  type StatoCredenziali,
} from "./azioni";

const vuoto: Stato = { errore: null, fatto: null };
const vuotoCredenziali: StatoCredenziali = { errore: null, fatto: null, credenziali: null };
const campo = "rounded-lg border border-zinc-300 px-3 py-2";
const pulsante = "rounded-lg bg-green-800 px-4 py-2 font-medium text-white disabled:opacity-50";

function Esito({ stato }: { stato: Stato }) {
  if (stato.errore) return <p role="alert" className="text-sm text-red-700">{stato.errore}</p>;
  if (stato.fatto) return <p role="status" className="text-sm text-green-800">{stato.fatto}</p>;
  return null;
}

function Credenziali({ c }: { c: NonNullable<StatoCredenziali["credenziali"]> }) {
  return (
    <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm">
      <p>
        Nome utente: <strong className="font-mono">{c.nomeUtente}</strong>
      </p>
      <p>
        Password provvisoria: <strong className="font-mono select-all">{c.password}</strong>
      </p>
      <p className="mt-1 text-amber-900">
        Si vede solo ora: consegnala di persona e fai cambiare la password al primo accesso.
      </p>
    </div>
  );
}

// ---------- Punti vendita ----------

export function ModuloNuovoPuntoVendita() {
  const [stato, azione, inCorso] = useActionState(creaPuntoVendita, vuoto);
  return (
    <form action={azione} className="flex flex-col gap-2 rounded-xl border border-zinc-200 p-4">
      <h2 className="font-medium">Nuovo punto vendita</h2>
      <input name="nome" required minLength={2} maxLength={80} placeholder="Nome (es. Roma Rutuli)" className={campo} />
      <input name="indirizzo" maxLength={200} placeholder="Indirizzo (facoltativo)" className={campo} />
      <Esito stato={stato} />
      <button type="submit" disabled={inCorso} className={pulsante}>
        {inCorso ? "Creazione…" : "Crea punto vendita"}
      </button>
    </form>
  );
}

export function ModuloPuntoVendita({ id, nome, indirizzo, attivo }: { id: number; nome: string; indirizzo: string | null; attivo: boolean }) {
  const [stato, azione, inCorso] = useActionState(modificaPuntoVendita, vuoto);
  const [statoA, azioneA, inCorsoA] = useActionState(attivaPuntoVendita, vuoto);
  return (
    <div className="flex flex-col gap-2">
      <form action={azione} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="id" value={id} />
        <input name="nome" defaultValue={nome} required minLength={2} maxLength={80} className={`${campo} min-w-0 flex-1`} />
        <input name="indirizzo" defaultValue={indirizzo ?? ""} maxLength={200} placeholder="Indirizzo" className={`${campo} min-w-0 flex-1`} />
        <button type="submit" disabled={inCorso} className="rounded-lg border border-zinc-300 px-3 py-2 text-sm">
          Salva
        </button>
      </form>
      <form
        action={azioneA}
        onSubmit={(e) => {
          if (attivo && !window.confirm(`Disattivare «${nome}»? Nessuno potrà più registrare litri lì.`)) e.preventDefault();
        }}
      >
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="attivo" value={attivo ? "no" : "si"} />
        <button
          type="submit"
          disabled={inCorsoA}
          className={`rounded border px-2 py-1 text-xs ${attivo ? "border-red-300 text-red-700" : "border-green-500 text-green-800"}`}
        >
          {attivo ? "Disattiva" : "Riattiva"}
        </button>
      </form>
      <Esito stato={stato.errore || stato.fatto ? stato : statoA} />
    </div>
  );
}

// ---------- Personale ----------

type PV = { id: number; nome: string };

function SceltaPuntiVendita({ punti, scelti }: { punti: PV[]; scelti: number[] }) {
  if (punti.length === 0) return <p className="text-sm text-zinc-500">Crea prima un punto vendita.</p>;
  return (
    <div className="flex flex-wrap gap-2">
      {punti.map((p) => (
        <label key={p.id} className="flex items-center gap-1 rounded border border-zinc-200 px-2 py-1 text-sm">
          <input type="checkbox" name="pv" value={p.id} defaultChecked={scelti.includes(p.id)} />
          {p.nome}
        </label>
      ))}
    </div>
  );
}

export function ModuloNuovoDipendente({ punti }: { punti: PV[] }) {
  const [giro, setGiro] = useState(0);
  return <NuovoDipendente key={giro} punti={punti} altro={() => setGiro((g) => g + 1)} />;
}

function NuovoDipendente({ punti, altro }: { punti: PV[]; altro: () => void }) {
  const [stato, azione, inCorso] = useActionState(creaDipendente, vuotoCredenziali);
  if (stato.credenziali && !stato.errore) {
    return (
      <div className="flex flex-col gap-2 rounded-xl border border-zinc-200 p-4">
        <Esito stato={stato} />
        <Credenziali c={stato.credenziali} />
        <button type="button" onClick={altro} className="self-start rounded-lg border border-zinc-300 px-3 py-2 text-sm">
          Crea un altro dipendente
        </button>
      </div>
    );
  }
  return (
    <form action={azione} className="flex flex-col gap-2 rounded-xl border border-zinc-200 p-4">
      <h2 className="font-medium">Nuovo dipendente</h2>
      <input name="nome" required maxLength={80} placeholder="Nome e cognome" className={campo} />
      <input
        name="nomeUtente"
        required
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        placeholder="Nome utente (es. mario.rossi)"
        className={campo}
      />
      <p className="text-xs text-zinc-500">Nome utente: minuscole, cifre, punto o trattino. Non si potrà cambiare.</p>
      <p className="text-sm font-medium">Dove lavora</p>
      <SceltaPuntiVendita punti={punti} scelti={[]} />
      <Esito stato={stato} />
      {stato.credenziali && <Credenziali c={stato.credenziali} />}
      <button type="submit" disabled={inCorso} className={pulsante}>
        {inCorso ? "Creazione…" : "Crea dipendente"}
      </button>
    </form>
  );
}

export function ModuloAccessi({ id, punti, scelti }: { id: string; punti: PV[]; scelti: number[] }) {
  const [stato, azione, inCorso] = useActionState(salvaAccessi, vuoto);
  return (
    <form action={azione} className="flex flex-col gap-2">
      <input type="hidden" name="id" value={id} />
      <SceltaPuntiVendita punti={punti} scelti={scelti} />
      <div className="flex items-center gap-2">
        <button type="submit" disabled={inCorso} className="rounded-lg border border-zinc-300 px-3 py-1 text-sm">
          Salva punti vendita
        </button>
        <Esito stato={stato} />
      </div>
    </form>
  );
}

export function PulsantiPersona({ id, nome, attivo }: { id: string; nome: string; attivo: boolean }) {
  const [stato, azione, inCorso] = useActionState(attivaPersona, vuoto);
  const [statoP, azioneP, inCorsoP] = useActionState(nuovaPassword, vuotoCredenziali);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <form
          action={azione}
          onSubmit={(e) => {
            if (attivo && !window.confirm(`Disattivare ${nome}? Non potrà più accedere.`)) e.preventDefault();
          }}
        >
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="attivo" value={attivo ? "no" : "si"} />
          <button
            type="submit"
            disabled={inCorso}
            className={`rounded border px-2 py-1 text-xs ${attivo ? "border-red-300 text-red-700" : "border-green-500 text-green-800"}`}
          >
            {attivo ? "Disattiva" : "Riattiva"}
          </button>
        </form>
        <form
          action={azioneP}
          onSubmit={(e) => {
            if (!window.confirm(`Creare una nuova password per ${nome}? Quella attuale smetterà di funzionare.`)) e.preventDefault();
          }}
        >
          <input type="hidden" name="id" value={id} />
          <button type="submit" disabled={inCorsoP} className="rounded border border-zinc-300 px-2 py-1 text-xs">
            Nuova password
          </button>
        </form>
      </div>
      <Esito stato={stato.errore || stato.fatto ? stato : statoP} />
      {statoP.credenziali && <Credenziali c={statoP.credenziali} />}
    </div>
  );
}

// ---------- Correzioni ----------

export function AnnullaMovimento({ tipo, id }: { tipo: "rifornimento" | "premio"; id: number }) {
  const [stato, azione, inCorso] = useActionState(annullaMovimento, vuoto);
  const [aperto, setAperto] = useState(false);
  if (stato.fatto) return <span className="text-xs text-green-800">{stato.fatto}</span>;
  if (!aperto) {
    return (
      <button type="button" onClick={() => setAperto(true)} className="text-xs text-red-700 underline">
        Annulla
      </button>
    );
  }
  return (
    <form action={azione} className="flex flex-wrap items-center gap-1">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="tipo" value={tipo} />
      <input name="motivo" required minLength={3} maxLength={200} placeholder="Motivo" className="rounded border border-zinc-300 px-2 py-1 text-xs" />
      <button type="submit" disabled={inCorso} className="rounded bg-red-700 px-2 py-1 text-xs text-white disabled:opacity-50">
        Conferma
      </button>
      <button type="button" onClick={() => setAperto(false)} className="text-xs underline">
        No
      </button>
      {stato.errore && <span className="text-xs text-red-700">{stato.errore}</span>}
    </form>
  );
}
