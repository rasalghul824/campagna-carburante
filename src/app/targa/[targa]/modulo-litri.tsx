"use client";

import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import { nuovoCodiceInvio } from "@/lib/client/codice-invio";
import { litri as formatoLitri } from "@/lib/formato";
import { salvaRifornimento, type StatoSalvataggio } from "../azioni";

const iniziale: StatoSalvataggio = { errore: null, salvato: null };

/** Litri da salvare. Dopo il salvataggio: nuova targa o altro rifornimento. */
export function ModuloLitri({ targa, nuova }: { targa: string; nuova: boolean }) {
  const [giro, setGiro] = useState(0);
  return <Modulo key={giro} targa={targa} nuova={nuova} altro={() => setGiro((g) => g + 1)} />;
}

function Modulo({ targa, nuova, altro }: { targa: string; nuova: boolean; altro: () => void }) {
  const [stato, azione, inCorso] = useActionState(salvaRifornimento, iniziale);
  // Stesso codice per i tocchi ripetuti dello stesso salvataggio: il database ne tiene uno.
  const codice = useRef<string | null>(null);

  if (stato.salvato) {
    return (
      <div role="status" className="flex flex-col gap-3 rounded-xl border border-green-300 bg-green-50 p-4">
        <p className="text-lg font-medium text-green-900">
          ✓ Salvati {formatoLitri(stato.salvato.litri)}
          {stato.salvato.nuova && " · tessera creata"}
        </p>
        <div className="flex gap-2">
          <Link href="/" className="flex-1 rounded-lg bg-green-800 px-4 py-3 text-center font-medium text-white">
            Nuova targa
          </Link>
          <button type="button" onClick={altro} className="rounded-lg border border-zinc-300 px-4 py-3 text-sm">
            Altro rifornimento
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      action={(dati) => {
        codice.current ??= nuovoCodiceInvio();
        dati.set("chiave", codice.current);
        azione(dati);
      }}
      className="flex flex-col gap-3 rounded-xl border border-zinc-200 p-4"
    >
      <input type="hidden" name="targa" value={targa} />
      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">Litri</span>
        <input
          name="litri"
          required
          autoFocus
          inputMode="decimal"
          autoComplete="off"
          placeholder="es. 45,5"
          className="rounded-lg border border-zinc-300 px-3 py-3 text-2xl"
        />
      </label>
      {stato.errore && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
          {stato.errore}
        </p>
      )}
      <button
        type="submit"
        disabled={inCorso}
        className="rounded-lg bg-green-800 px-4 py-3 text-lg font-medium text-white disabled:opacity-50"
      >
        {inCorso ? "Salvataggio…" : nuova ? "Crea tessera e salva" : "Salva"}
      </button>
    </form>
  );
}
