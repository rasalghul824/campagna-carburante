"use client";

import { useActionState, useState } from "react";
import { euro } from "@/lib/formato";
import { riscuotiPremio, type StatoPremio } from "../azioni";

const iniziale: StatoPremio = { errore: null, dato: null };

/**
 * Il cliente ha raggiunto i 600 litri: può riscuotere o continuare ad accumulare.
 * Due tocchi (riscuote → conferma) per non registrare un premio per sbaglio.
 */
export function PulsantePremio({ tesseraId, euroMaturati }: { tesseraId: number; euroMaturati: number }) {
  const [stato, azione, inCorso] = useActionState(riscuotiPremio, iniziale);
  const [chiede, setChiede] = useState(false);

  if (stato.dato) {
    return (
      <p role="status" className="rounded-xl border border-green-300 bg-green-50 p-4 text-lg font-medium text-green-900">
        ✓ Premio registrato: consegna {euro(stato.dato.euro)} al cliente.
      </p>
    );
  }

  if (!chiede) {
    return (
      <button
        type="button"
        onClick={() => setChiede(true)}
        className="rounded-xl border-2 border-green-700 bg-green-50 px-4 py-3 text-lg font-medium text-green-900"
      >
        Il cliente riscuote {euro(euroMaturati)}
      </button>
    );
  }

  return (
    <form action={azione} className="flex flex-col gap-3 rounded-xl border-2 border-green-700 bg-green-50 p-4">
      <input type="hidden" name="tesseraId" value={tesseraId} />
      <p className="font-medium">Consegna {euro(euroMaturati)} al cliente e conferma.</p>
      {stato.errore && (
        <p role="alert" className="text-sm text-red-700">
          {stato.errore}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={inCorso}
          className="flex-1 rounded-lg bg-green-800 px-4 py-3 font-medium text-white disabled:opacity-50"
        >
          {inCorso ? "Registrazione…" : "Conferma premio"}
        </button>
        <button type="button" onClick={() => setChiede(false)} className="rounded-lg border border-zinc-300 px-4 py-3">
          Annulla
        </button>
      </div>
    </form>
  );
}
