import type { Metadata } from "next";
import { Suspense } from "react";
import { nomeAzione } from "@/lib/dominio/pannello";
import { dataOra } from "@/lib/formato";
import { richiediTitolare } from "@/lib/server/utente";
import { personale, registro, totaliPuntiVendita } from "@/lib/server/pannello";
import { Caricamento, Menu, Pagina } from "../menu";

export const metadata: Metadata = { title: "Registro · Campagna Carburante" };

export default function PaginaRegistro() {
  return (
    <Pagina>
      <Suspense fallback={<Caricamento />}>
        <Registro />
      </Suspense>
    </Pagina>
  );
}

/** Dettagli leggibili: nomi al posto dei codici dove possibile. */
function dettagli(d: Record<string, unknown>, persone: Map<string, string>, punti: Map<number, string>): string {
  const parti: string[] = [];
  if (typeof d.targa === "string") parti.push(d.targa);
  if (typeof d.nome === "string") parti.push(d.nome);
  if (typeof d.profilo_id === "string" && typeof d.nome !== "string") parti.push(persone.get(d.profilo_id) ?? "");
  if (d.punto_vendita_id !== undefined) parti.push(punti.get(Number(d.punto_vendita_id)) ?? "");
  if (typeof d.euro === "number") parti.push(`${d.euro} €`);
  if (typeof d.attivo === "boolean") parti.push(d.attivo ? "attivo" : "disattivato");
  if (typeof d.motivo === "string") parti.push(`motivo: ${d.motivo}`);
  return parti.filter(Boolean).join(" · ");
}

async function Registro() {
  await richiediTitolare();
  const [voci, persone, punti] = await Promise.all([registro(300), personale(), totaliPuntiVendita()]);
  const nomi = new Map(persone.map((p) => [p.id, p.nome]));
  const pv = new Map(punti.map((p) => [p.id, p.nome]));
  return (
    <>
      <Menu attiva="/titolare/registro" />
      <h1 className="text-2xl font-semibold">Registro attività</h1>
      <p className="text-sm text-zinc-600">Le ultime 300 operazioni. Il registro non si può modificare né cancellare.</p>
      <ul className="divide-y divide-zinc-100 text-sm">
        {voci.map((v) => (
          <li key={v.id} className="flex flex-wrap gap-x-3 py-2">
            <span className="whitespace-nowrap text-zinc-500">{dataOra(v.quando)}</span>
            <span className="font-medium">{nomi.get(v.utente) ?? "?"}</span>
            <span>{nomeAzione(v.azione)}</span>
            <span className="text-zinc-600">{dettagli(v.dettagli, nomi, pv)}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
