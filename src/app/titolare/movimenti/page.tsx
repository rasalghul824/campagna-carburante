import type { Metadata } from "next";
import { Suspense } from "react";
import { leggiFiltriMovimenti } from "@/lib/dominio/pannello";
import { dataOra, euro, litri } from "@/lib/formato";
import { richiediTitolare } from "@/lib/server/utente";
import { movimenti, personale, totaliPuntiVendita } from "@/lib/server/pannello";
import { Caricamento, Menu, Pagina } from "../menu";
import { AnnullaMovimento } from "../moduli";

export const metadata: Metadata = { title: "Movimenti · Campagna Carburante" };
const LIMITE = 300;

export default function PaginaMovimenti({ searchParams }: PageProps<"/titolare/movimenti">) {
  return (
    <Pagina>
      <Suspense fallback={<Caricamento />}>
        <Movimenti searchParams={searchParams} />
      </Suspense>
    </Pagina>
  );
}

async function Movimenti({ searchParams }: { searchParams: PageProps<"/titolare/movimenti">["searchParams"] }) {
  await richiediTitolare();
  const f = leggiFiltriMovimenti(await searchParams);
  const [{ righe, troncato }, punti, persone] = await Promise.all([movimenti(f, LIMITE), totaliPuntiVendita(), personale()]);
  const nomePv = new Map(punti.map((p) => [p.id, p.nome]));
  const nomePersona = new Map(persone.map((p) => [p.id, p.nome]));
  const validi = righe.filter((r) => !r.annullato);
  const litriTot = validi.filter((r) => r.tipo === "rifornimento").reduce((s, r) => s + r.litri, 0);
  const euroTot = validi.filter((r) => r.tipo === "premio").reduce((s, r) => s + (r.euro ?? 0), 0);
  const query = new URLSearchParams({ dal: f.dal, al: f.al, ...(f.puntoVendita ? { pv: String(f.puntoVendita) } : {}), ...(f.targa ? { targa: f.targa } : {}) });

  return (
    <>
      <Menu attiva="/titolare/movimenti" />
      <h1 className="text-2xl font-semibold">Movimenti</h1>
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
          Dal
          <input type="date" name="dal" defaultValue={f.dal} className="rounded border border-zinc-300 px-2 py-2" />
        </label>
        <label className="flex flex-col">
          Al
          <input type="date" name="al" defaultValue={f.al} className="rounded border border-zinc-300 px-2 py-2" />
        </label>
        <label className="flex flex-col">
          Targa (anche parte)
          <input name="targa" defaultValue={f.targa} className="rounded border border-zinc-300 px-2 py-2 uppercase" />
        </label>
        <button type="submit" className="rounded-lg bg-green-800 px-4 py-2 font-medium text-white">
          Filtra
        </button>
        <a href={`/titolare/export/movimenti?${query}`} className="rounded-lg border border-zinc-300 px-4 py-2">
          Scarica per Excel
        </a>
      </form>

      <p className="text-sm">
        <strong>{litri(litriTot)}</strong> in {validi.filter((r) => r.tipo === "rifornimento").length} rifornimenti ·
        premi <strong>{euro(euroTot)}</strong> (annullati esclusi)
        {troncato && <span className="ml-2 text-amber-800">· mostrati solo i più recenti: restringi il periodo o scarica il file</span>}
      </p>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-zinc-500">
            <tr>
              <th className="py-2 pr-3">Quando</th>
              <th className="pr-3">Targa</th>
              <th className="pr-3">Punto vendita</th>
              <th className="pr-3 text-right">Movimento</th>
              <th className="pr-3">Chi</th>
              <th></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {righe.map((r) => (
              <tr key={`${r.tipo}-${r.id}`} className={r.annullato ? "text-zinc-400" : ""}>
                <td className="py-2 pr-3 whitespace-nowrap">{dataOra(r.quando)}</td>
                <td className="pr-3 font-mono">{r.targa}</td>
                <td className="pr-3">{nomePv.get(r.puntoVendita) ?? "?"}</td>
                <td className={`pr-3 text-right whitespace-nowrap ${r.annullato ? "line-through" : r.tipo === "premio" ? "font-medium text-green-800" : ""}`}>
                  {r.tipo === "rifornimento" ? `+ ${litri(r.litri)}` : `premio ${euro(r.euro ?? 0)}`}
                </td>
                <td className="pr-3">{nomePersona.get(r.autore) ?? "?"}</td>
                <td className="whitespace-nowrap">
                  {r.annullato ? <span className="text-xs" title={r.motivo ?? ""}>annullato: {r.motivo}</span> : <AnnullaMovimento tipo={r.tipo} id={r.id} />}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {righe.length === 0 && <p className="mt-2 text-sm text-zinc-600">Nessun movimento con questi filtri.</p>}
      </div>
    </>
  );
}
