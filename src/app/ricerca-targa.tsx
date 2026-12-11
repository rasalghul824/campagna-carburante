"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { controllaTarga } from "@/lib/dominio/targa";

/** Primo passo del dipendente: la targa. Poi si apre la sua tessera (o la si crea). */
export function RicercaTarga() {
  const router = useRouter();
  const [errore, setErrore] = useState<string | null>(null);
  const [inCorso, avvia] = useTransition();

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const esito = controllaTarga(String(new FormData(e.currentTarget).get("targa") ?? ""));
        if (!esito.valida) return setErrore(esito.errore);
        setErrore(null);
        avvia(() => router.push(`/targa/${esito.targa}`));
      }}
    >
      <label htmlFor="targa" className="text-sm font-medium">
        Targa
      </label>
      <div className="flex gap-2">
        <input
          id="targa"
          name="targa"
          required
          autoFocus
          autoComplete="off"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          maxLength={14}
          placeholder="AB123CD"
          className="min-w-0 flex-1 rounded-lg border border-zinc-300 px-3 py-3 font-mono text-2xl uppercase tracking-wider"
        />
        <button
          type="submit"
          disabled={inCorso}
          className="rounded-lg bg-green-800 px-5 py-3 text-lg font-medium text-white disabled:opacity-50"
        >
          {inCorso ? "…" : "Avanti"}
        </button>
      </div>
      {errore && (
        <p role="alert" className="text-sm text-red-700">
          {errore}
        </p>
      )}
    </form>
  );
}
