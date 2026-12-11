import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { euro, litri } from "@/lib/formato";
import { richiediTitolare } from "@/lib/server/utente";
import { totaliPuntiVendita } from "@/lib/server/pannello";
import { Caricamento, Menu, Pagina } from "./menu";

export const metadata: Metadata = { title: "Pannello · Campagna Carburante" };

export default function PaginaRiepilogo() {
  return (
    <Pagina>
      <Suspense fallback={<Caricamento />}>
        <Riepilogo />
      </Suspense>
    </Pagina>
  );
}

async function Riepilogo() {
  await richiediTitolare();
  const punti = await totaliPuntiVendita();
  const somma = (k: "tessere" | "litri" | "rifornimenti" | "litriOggi" | "rifornimentiOggi" | "riscossioni" | "euro" | "daPremiare") =>
    punti.reduce((s, p) => s + p[k], 0);
  return (
    <>
      <Menu attiva="/titolare" />
      <h1 className="text-2xl font-semibold">Riepilogo della campagna</h1>
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Litri oggi", litri(somma("litriOggi")), `${somma("rifornimentiOggi")} rifornimenti`],
          ["Litri in tutto", litri(somma("litri")), `${somma("rifornimenti")} rifornimenti`],
          ["Premi riscossi", euro(somma("euro")), `${somma("riscossioni")} riscossioni`],
          ["Clienti da premiare", String(somma("daPremiare")), `${somma("tessere")} tessere`],
        ].map(([titolo, valore, nota]) => (
          <div key={titolo} className="rounded-xl border border-zinc-200 p-3">
            <p className="text-xs text-zinc-500">{titolo}</p>
            <p className="text-2xl font-semibold">{valore}</p>
            <p className="text-xs text-zinc-500">{nota}</p>
          </div>
        ))}
      </section>
      <section className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-zinc-500">
            <tr>
              <th className="py-2 pr-3">Punto vendita</th>
              <th className="pr-3 text-right">Oggi</th>
              <th className="pr-3 text-right">Litri in tutto</th>
              <th className="pr-3 text-right">Tessere</th>
              <th className="pr-3 text-right">Premi</th>
              <th className="text-right">Da premiare</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {punti.map((p) => (
              <tr key={p.id} className={p.attivo ? "" : "text-zinc-400"}>
                <td className="py-2 pr-3">
                  <Link href={`/titolare/movimenti?pv=${p.id}`} className="underline">
                    {p.nome}
                  </Link>
                  {!p.attivo && " (disattivato)"}
                </td>
                <td className="pr-3 text-right">{litri(p.litriOggi)}</td>
                <td className="pr-3 text-right">{litri(p.litri)}</td>
                <td className="pr-3 text-right">{p.tessere}</td>
                <td className="pr-3 text-right">{euro(p.euro)}</td>
                <td className="text-right">
                  {p.daPremiare > 0 ? (
                    <Link href={`/titolare/clienti?pv=${p.id}&solo=premio`} className="font-medium text-green-800 underline">
                      {p.daPremiare}
                    </Link>
                  ) : (
                    0
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {punti.length === 0 && (
          <p className="mt-2 text-sm text-zinc-600">
            Nessun punto vendita: <Link href="/titolare/punti-vendita" className="underline">creane uno</Link>.
          </p>
        )}
      </section>
    </>
  );
}
