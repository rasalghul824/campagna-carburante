import type { Metadata } from "next";
import { Suspense } from "react";
import { litri } from "@/lib/formato";
import { richiediTitolare } from "@/lib/server/utente";
import { totaliPuntiVendita } from "@/lib/server/pannello";
import { Caricamento, Menu, Pagina } from "../menu";
import { ModuloNuovoPuntoVendita, ModuloPuntoVendita } from "../moduli";

export const metadata: Metadata = { title: "Punti vendita · Campagna Carburante" };

export default function PaginaPuntiVendita() {
  return (
    <Pagina>
      <Suspense fallback={<Caricamento />}>
        <PuntiVendita />
      </Suspense>
    </Pagina>
  );
}

async function PuntiVendita() {
  await richiediTitolare();
  const punti = await totaliPuntiVendita();
  return (
    <>
      <Menu attiva="/titolare/punti-vendita" />
      <h1 className="text-2xl font-semibold">Punti vendita</h1>
      <ModuloNuovoPuntoVendita />
      <ul className="flex flex-col gap-3">
        {punti.map((p) => (
          <li key={p.id} className={`rounded-xl border p-4 ${p.attivo ? "border-zinc-200" : "border-zinc-200 bg-zinc-50"}`}>
            <p className="mb-2 text-xs text-zinc-500">
              {p.attivo ? "Attivo" : "Disattivato"} · {p.tessere} tessere · {litri(p.litri)}
            </p>
            <ModuloPuntoVendita id={p.id} nome={p.nome} indirizzo={p.indirizzo} attivo={p.attivo} />
          </li>
        ))}
      </ul>
      <p className="text-xs text-zinc-500">
        I punti vendita non si cancellano (resterebbero rifornimenti senza luogo): si disattivano. In un punto vendita
        disattivato nessuno registra più litri, ma i dati restano.
      </p>
    </>
  );
}
