import { NextResponse, type NextRequest } from "next/server";
import { creaCsv } from "@/lib/dominio/csv";
import { leggiFiltriClienti, leggiFiltriMovimenti, oggiItalia } from "@/lib/dominio/pannello";
import { dataOra } from "@/lib/formato";
import { utenteCorrente } from "@/lib/server/utente";
import { clienti, movimenti, personale, totaliPuntiVendita } from "@/lib/server/pannello";

const MASSIMO = 50_000;

/** Export CSV per Excel, solo per il titolare: movimenti o clienti, con gli stessi filtri delle pagine. */
export async function GET(request: NextRequest, { params }: RouteContext<"/titolare/export/[tipo]">) {
  const utente = await utenteCorrente();
  // A chi non è titolare l'indirizzo risulta inesistente.
  if (!utente || utente.ruolo !== "titolare") return new NextResponse("Non trovato", { status: 404 });

  const { tipo } = await params;
  const parametri = Object.fromEntries(request.nextUrl.searchParams);
  let csv: string;
  let nome: string;

  if (tipo === "movimenti") {
    const f = leggiFiltriMovimenti(parametri);
    const [{ righe }, punti, persone] = await Promise.all([movimenti(f, MASSIMO), totaliPuntiVendita(), personale()]);
    const pv = new Map(punti.map((p) => [p.id, p.nome]));
    const chi = new Map(persone.map((p) => [p.id, p.nome]));
    csv = creaCsv(righe, [
      { titolo: "Data e ora", valore: (r) => dataOra(r.quando) },
      { titolo: "Tipo", valore: (r) => r.tipo },
      { titolo: "Targa", valore: (r) => r.targa },
      { titolo: "Punto vendita", valore: (r) => pv.get(r.puntoVendita) },
      { titolo: "Litri", valore: (r) => (r.tipo === "rifornimento" ? r.litri : -r.litri) },
      { titolo: "Euro premio", valore: (r) => r.euro },
      { titolo: "Registrato da", valore: (r) => chi.get(r.autore) },
      { titolo: "Annullato", valore: (r) => r.annullato },
      { titolo: "Motivo annullamento", valore: (r) => r.motivo },
    ]);
    nome = `movimenti-${f.dal}-${f.al}`;
  } else if (tipo === "clienti") {
    const { righe } = await clienti(leggiFiltriClienti(parametri), MASSIMO);
    csv = creaCsv(righe, [
      { titolo: "Targa", valore: (c) => c.targa },
      { titolo: "Punto vendita", valore: (c) => c.puntoVendita },
      { titolo: "Attiva", valore: (c) => c.attiva },
      { titolo: "Litri raccolti", valore: (c) => c.litriDisponibili },
      { titolo: "Premi maturati", valore: (c) => c.premiMaturati },
      { titolo: "Litri in tutto", valore: (c) => c.litriTotali },
      { titolo: "Riscossioni", valore: (c) => c.riscossioni },
      { titolo: "Euro riscossi", valore: (c) => c.euroRiscossi },
      { titolo: "Ultimo rifornimento", valore: (c) => (c.ultimoRifornimento ? dataOra(c.ultimoRifornimento) : null) },
    ]);
    nome = `clienti-${oggiItalia()}`;
  } else {
    return new NextResponse("Non trovato", { status: 404 });
  }

  return new NextResponse(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="campagna-carburante-${nome}.csv"`,
      "cache-control": "private, no-store",
    },
  });
}
