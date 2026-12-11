import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { controllaTarga } from "@/lib/dominio/targa";
import { BONUS_EURO, SOGLIA_LITRI } from "@/lib/dominio/regole";
import { dataOra, euro, litri } from "@/lib/formato";
import { richiediPuntoVendita } from "@/lib/server/utente";
import { leggiTessera } from "@/lib/server/tessere";
import { ModuloLitri } from "./modulo-litri";
import { PulsantePremio } from "./pulsante-premio";

export const metadata: Metadata = { title: "Targa · Campagna Carburante" };

export default function PaginaTarga({ params }: PageProps<"/targa/[targa]">) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-5 px-6 py-6">
      <Link href="/" className="text-sm underline">
        ← Nuova targa
      </Link>
      <Suspense fallback={<p className="text-sm text-zinc-500">Caricamento…</p>}>
        <Tessera params={params} />
      </Suspense>
    </main>
  );
}

async function Tessera({ params }: { params: PageProps<"/targa/[targa]">["params"] }) {
  const esito = controllaTarga(decodeURIComponent((await params).targa));
  if (!esito.valida) return <p role="alert" className="text-red-700">{esito.errore}</p>;

  const { utente, puntoVendita } = await richiediPuntoVendita();
  const tessera = await leggiTessera(puntoVendita.id, esito.targa, utente.id);

  return (
    <>
      <header>
        <h1 className="font-mono text-3xl font-semibold tracking-wider">{esito.targa}</h1>
        <p className="text-sm text-zinc-600">{puntoVendita.nome}</p>
      </header>

      {!tessera ? (
        <div role="status" className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-sky-900">
          <p className="font-medium">Nuova tessera in questo punto vendita.</p>
          <p className="text-sm">Controlla la targa: dopo il salvataggio non si può più cambiare.</p>
          {esito.avviso && <p className="mt-1 text-sm font-medium text-amber-800">⚠ {esito.avviso}</p>}
        </div>
      ) : (
        <section className="rounded-xl border border-zinc-200 p-4">
          <p className="text-sm text-zinc-600">Litri raccolti</p>
          <p className="text-4xl font-semibold">{litri(tessera.riepilogo.litriDisponibili)}</p>
          {tessera.riepilogo.dirittoPremio ? (
            <p className="mt-1 font-medium text-green-800">
              Premio maturato: {tessera.riepilogo.premiMaturati} × {BONUS_EURO} € = {euro(tessera.riepilogo.euroMaturati)}.
              Il cliente può riscuotere o continuare ad accumulare.
            </p>
          ) : (
            <p className="mt-1 text-zinc-700">
              Mancano {litri(tessera.riepilogo.litriMancanti)} ai {SOGLIA_LITRI} L
            </p>
          )}
          <p className="mt-2 text-xs text-zinc-500">
            In tutto {litri(tessera.riepilogo.litriTotali)} · premi riscossi {tessera.riepilogo.riscossioni} (
            {euro(tessera.riepilogo.euroRiscossi)})
          </p>
        </section>
      )}

      {tessera && !tessera.riepilogo.attiva ? (
        <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Tessera disattivata dal titolare: non si possono aggiungere litri.
        </p>
      ) : (
        <>
          {tessera?.riepilogo.dirittoPremio && (
            <PulsantePremio tesseraId={tessera.riepilogo.id} euroMaturati={tessera.riepilogo.euroMaturati} />
          )}
          <ModuloLitri targa={esito.targa} nuova={!tessera} />
        </>
      )}

      {tessera && tessera.movimenti.length > 0 && (
        <section>
          <h2 className="mb-1 text-sm font-medium text-zinc-600">Ultimi movimenti</h2>
          <ul className="divide-y divide-zinc-100 rounded-xl border border-zinc-200 text-sm">
            {tessera.movimenti.map((m) => (
              <li key={`${m.tipo}-${m.id}`} className={`flex justify-between px-3 py-2 ${m.annullato ? "text-zinc-400 line-through" : ""}`}>
                <span>
                  {dataOra(m.quando)} · {m.mio ? "tu" : "collega"}
                </span>
                <span className={m.tipo === "premio" ? "font-medium text-green-800" : ""}>
                  {m.tipo === "rifornimento" ? `+ ${litri(m.litri)}` : `premio ${euro(m.euro)} (− ${litri(m.litri)})`}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
