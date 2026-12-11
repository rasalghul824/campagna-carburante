import "server-only";
import { cookies } from "next/headers";
import { OPZIONI_COOKIE_SESSIONE } from "@/lib/cookie-sessione";
import { COOKIE_PUNTO_VENDITA } from "@/lib/instradamento";

/** Ricorda il punto vendita scelto per la giornata (12 ore). */
export async function salvaPuntoVendita(id: number) {
  (await cookies()).set(COOKIE_PUNTO_VENDITA, String(id), { ...OPZIONI_COOKIE_SESSIONE, maxAge: 60 * 60 * 12 });
}

export async function cancellaPuntoVendita() {
  (await cookies()).delete(COOKIE_PUNTO_VENDITA);
}
