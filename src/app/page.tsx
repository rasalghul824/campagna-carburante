import Link from "next/link";
import { Suspense } from "react";
import { BONUS_EURO, SOGLIA_LITRI } from "@/lib/dominio/regole";
import { richiediPuntoVendita } from "@/lib/server/utente";
import { PulsanteEsci } from "./pulsante-esci";
import { RicercaTarga } from "./ricerca-targa";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-6 px-6 py-8">
      <Suspense fallback={<p className="text-sm text-zinc-500">Caricamento…</p>}>
        <Benvenuto />
      </Suspense>
    </main>
  );
}

async function Benvenuto() {
  const { utente, puntoVendita } = await richiediPuntoVendita();
  return (
    <>
      <header className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Ciao, {utente.nome}</h1>
          <p className="text-sm text-zinc-600">
            {puntoVendita.nome} ·{" "}
            <Link href="/punto-vendita" className="underline">
              cambia
            </Link>
          </p>
        </div>
        <PulsanteEsci />
      </header>

      <section className="flex flex-col gap-2 rounded-xl border border-zinc-200 p-4">
        <RicercaTarga />
        <p className="text-xs text-zinc-500">
          Spazi e trattini non contano. Se la targa non ha ancora una tessera qui, la crei con il primo rifornimento.
          Promozione: {BONUS_EURO} € ogni {SOGLIA_LITRI} litri.
        </p>
      </section>

      <nav className="flex flex-wrap gap-4 text-sm">
        {utente.ruolo === "titolare" && (
          <Link href="/titolare" className="font-medium underline">
            Pannello del titolare
          </Link>
        )}
        <Link href="/account" className="underline">
          Cambia password
        </Link>
      </nav>
    </>
  );
}
