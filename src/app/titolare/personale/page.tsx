import type { Metadata } from "next";
import { Suspense } from "react";
import { richiediTitolare } from "@/lib/server/utente";
import { personale, totaliPuntiVendita } from "@/lib/server/pannello";
import { Caricamento, Menu, Pagina } from "../menu";
import { ModuloAccessi, ModuloNuovoDipendente, PulsantiPersona } from "../moduli";

export const metadata: Metadata = { title: "Personale · Campagna Carburante" };

export default function PaginaPersonale() {
  return (
    <Pagina>
      <Suspense fallback={<Caricamento />}>
        <Personale />
      </Suspense>
    </Pagina>
  );
}

async function Personale() {
  const titolare = await richiediTitolare();
  const [persone, punti] = await Promise.all([personale(), totaliPuntiVendita()]);
  const attivi = punti.filter((p) => p.attivo).map((p) => ({ id: p.id, nome: p.nome }));
  return (
    <>
      <Menu attiva="/titolare/personale" />
      <h1 className="text-2xl font-semibold">Personale</h1>
      <ModuloNuovoDipendente punti={attivi} />
      <ul className="flex flex-col gap-3">
        {persone.map((p) => (
          <li key={p.id} className={`flex flex-col gap-2 rounded-xl border p-4 ${p.attivo ? "border-zinc-200" : "border-zinc-200 bg-zinc-50 text-zinc-500"}`}>
            <p>
              <strong>{p.nome}</strong> · <span className="font-mono text-sm">{p.nomeUtente}</span> · {p.ruolo}
              {!p.attivo && " · disattivato"}
              {p.id === titolare.id && " · tu"}
            </p>
            {p.ruolo === "dipendente" ? (
              <>
                <ModuloAccessi id={p.id} punti={attivi} scelti={p.puntiVendita} />
                <PulsantiPersona id={p.id} nome={p.nome} attivo={p.attivo} />
              </>
            ) : (
              <p className="text-xs">Il titolare lavora in tutti i punti vendita.</p>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
