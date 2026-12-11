import Link from "next/link";

const VOCI = [
  { href: "/titolare", nome: "Riepilogo" },
  { href: "/titolare/movimenti", nome: "Movimenti" },
  { href: "/titolare/clienti", nome: "Clienti" },
  { href: "/titolare/punti-vendita", nome: "Punti vendita" },
  { href: "/titolare/personale", nome: "Personale" },
  { href: "/titolare/registro", nome: "Registro" },
] as const;

/** Menu del pannello: si mostra solo dentro le pagine già controllate (titolare). */
export function Menu({ attiva }: { attiva: (typeof VOCI)[number]["href"] }) {
  return (
    <nav className="flex flex-wrap items-center gap-2 border-b border-zinc-200 pb-3 text-sm">
      <Link href="/" className="mr-2 underline">
        ← App
      </Link>
      {VOCI.map((v) => (
        <Link
          key={v.href}
          href={v.href}
          className={`rounded-lg px-3 py-1 ${v.href === attiva ? "bg-green-800 text-white" : "border border-zinc-300"}`}
        >
          {v.nome}
        </Link>
      ))}
    </nav>
  );
}

export function Pagina({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col gap-5 px-4 py-6">{children}</main>;
}

export function Caricamento() {
  return <p className="text-sm text-zinc-500">Caricamento…</p>;
}
