import { z } from "zod";
import { LITRI_MASSIMI_RIGA } from "./regole";

/**
 * Litri scritti all'italiana: "45,5", "45.5", " 45 ", "45,50 L".
 * Rifiuta separatori delle migliaia e più di due decimali.
 */
export function leggiLitri(valore: unknown): number | null {
  if (typeof valore === "number") return Number.isFinite(valore) ? valore : null;
  if (typeof valore !== "string") return null;
  const pulito = valore.trim().replace(/\s*l(itri)?$/i, "").replace(",", ".");
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(pulito)) return null;
  return Number(pulito);
}

export const schemaLitri = z
  .unknown()
  .transform((v, ctx) => {
    const n = leggiLitri(v);
    if (n === null) {
      ctx.addIssue({ code: "custom", message: "Litri non validi (es. 45,5)" });
      return z.NEVER;
    }
    return n;
  })
  .pipe(
    z
      .number()
      .gt(0, "I litri devono essere più di zero")
      .max(LITRI_MASSIMI_RIGA, `Più di ${LITRI_MASSIMI_RIGA} litri in un rifornimento: controlla`),
  );
