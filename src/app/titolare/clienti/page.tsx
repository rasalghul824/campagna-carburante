import type { Metadata } from "next";
import { Suspense } from "react";
import { leggiFiltriClienti } from "@/lib/dominio/pannello";
import { SOGLIA_LITRI } from "@/lib/dominio/regole";
import { euro, litri } from "@/lib/formato";
import { richiediTitolare } from "@/lib/server/utente";
import { clienti, totaliPuntiVendita } from "@/lib/server/pannello";
import { Caricamento, Menu, Pagina } from "../menu";

export const metadata: Metadata = { title: "Clienti · Campagna Carburante" };
const LIMITE = 500;

export default function PaginaClienti({ searchParams }: PageProps<"/titolare/clienti">) {
  return (
    <Pagina>
      <Suspense fallback={<Caricamento />}>
        <Clienti searchParams={searchParams} />
      </Suspense>
    </Pagina>
  );
}

async function Clienti({ searchParams }: { searchParams: PageProps<"/titolare/clienti">["searchParams"] }) {
  await richiediTitolare();
  const f = leggiFiltriClienti(await searchParams);
  const [{ righe, troncato }, punti] = await Promise.all([clienti(f, LIMITE), totaliPuntiVendita()]);
  const query = new URLSearchParams({
    ...(f.puntoVendita ? { pv: String(f.puntoVendita) } : {}),
    ...(f.soloPremio ? { solo: "premio" } : {}),
    ...(f.targa ? { targa: f.targa } : {}),
  });

  return (
    <>
      <Menu attiva="/titolare/clienti" />
      <h1 className="text-2xl font-semibold">Clienti</h1>
      <form className="flex flex-wrap items-end gap-2 text-sm">
        <label className="flex flex-col">
          Punto vendita
          <select name="pv" defaultValue={f.puntoVendita ?? ""} className="rounded border border-zinc-300 px-2 py-2">
            <option value="">Tutti</option>
            {punti.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col">
          Targa (anche parte)
          <input name="targa" defaultValue={f.targa} className="rounded border border-zinc-300 px-2 py-2 uppercase" />
        </label>
        <label className="flex items-center gap-1 py-2">
          <input type="checkbox" name="solo" value="premio" defaultChecked={f.soloPremio} /> solo da premiare
        </label>
        <button type="submit" className="rounded-lg bg-green-800 px-4 py-2 font-medium text-white">
          Filtra
        </button>
        <a href={`/titolare/export/clienti?${query}`} className="rounded-lg border border-zinc-300 px-4 py-2">
          Scarica per Excel
        </a>
      </form>
      <p className="text-sm text-zinc-600">
        {righe.length} tessere{troncato && " (solo le prime: usa i filtri o scarica il file)"}. Chi ha raggiunto i {SOGLIA_LITRI} L è in cima.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-zinc-500">
            <tr>
              <th className="py-2 pr-3">Targa</th>
              <th className="pr-3">Punto vendita</th>
              <th className="pr-3 text-right">Litri raccolti</th>
              <th className="pr-3 text-right">In tutto</th>
              <th className="pr-3 text-right">Premi riscossi</th>
              <th className="text-right">Ultimo rifornimento</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {righe.map((c) => (
              <tr key={c.id} className={c.attiva ? "" : "text-zinc-400"}>
                <td className="py-2 pr-3 font-mono">
                  {c.targa}
                  {!c.attiva && <span className="ml-1 font-sans text-xs">(disattivata)</span>}
                </td>
                <td className="pr-3">{c.puntoVendita}</td>
                <td className={`pr-3 text-right ${c.dirittoPremio ? "font-medium text-green-800" : ""}`}>
                  {litri(c.litriDisponibili)}
                  {c.dirittoPremio && ` · ${c.premiMaturati} premio/i`}
                </td>
                <td className="pr-3 text-right">{litri(c.litriTotali)}</td>
                <td className="pr-3 text-right">
                  {c.riscossioni} ({euro(c.euroRiscossi)})
                </td>
                <td className="text-right">
                  {c.ultimoRifornimento ? new Date(c.ultimoRifornimento).toLocaleDateString("it-IT", { timeZone: "Europe/Rome" }) : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
