import { BONUS_EURO, SOGLIA_LITRI } from "@/lib/dominio/regole";

/** Pagina provvisoria della Fase 0: dalla Fase 2 qui ci saranno accesso e ricerca targa. */
export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-3 px-6">
      <h1 className="text-2xl font-semibold">Campagna Carburante</h1>
      <p className="text-sm text-zinc-600">
        {BONUS_EURO} € ogni {SOGLIA_LITRI} litri. App in preparazione.
      </p>
    </main>
  );
}
