import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { contesto } from "@/lib/server/utente";
import { PulsanteEsci } from "../pulsante-esci";
import { scegliPuntoVendita } from "./azioni";

export const metadata: Metadata = { title: "Punto vendita · Campagna Carburante" };

export default function PaginaPuntoVendita() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col gap-6 px-6 py-8">
      <Suspense fallback={<p className="text-sm text-zinc-500">Caricamento…</p>}>
        <Scelta />
      </Suspense>
    </main>
  );
}

async function Scelta() {
  const { utente, ammessi, puntoVendita } = await contesto();
  return (
    <>
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Dove lavori oggi?</h1>
        <PulsanteEsci />
      </header>
      {ammessi.length === 0 ? (
        <p role="status" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {utente.ruolo === "titolare"
            ? "Non c'è ancora nessun punto vendita attivo: crealo dal pannello del titolare."
            : "Non sei assegnato a nessun punto vendita. Rivolgiti al titolare."}
        </p>
      ) : (
        <form action={scegliPuntoVendita} className="flex flex-col gap-3">
          {ammessi.map((p) => (
            <button
              key={p.id}
              type="submit"
              name="id"
              value={p.id}
              className={`rounded-lg border px-4 py-4 text-left text-base font-medium ${
                p.id === puntoVendita?.id ? "border-green-800 bg-green-50" : "border-zinc-300"
              }`}
            >
              {p.nome}
            </button>
          ))}
        </form>
      )}
      {utente.ruolo === "titolare" && (
        <Link href="/titolare" className="font-medium underline">
          Apri il pannello del titolare
        </Link>
      )}
    </>
  );
}
