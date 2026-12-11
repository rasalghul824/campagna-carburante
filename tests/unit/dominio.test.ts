import { describe, expect, it } from "vitest";
import { calcolaSaldo, riscossione, type PremioPerSaldo } from "@/lib/dominio/saldo";
import { controllaTarga, normalizzaTarga } from "@/lib/dominio/targa";
import { leggiLitri, schemaLitri } from "@/lib/dominio/litri";

const r = (...litri: number[]) => litri.map((l) => ({ litri: l, annullato: false }));
const premio = (litriAzzerati: number, annullato = false): PremioPerSaldo => ({
  litriAzzerati,
  euro: (litriAzzerati / 600) * 5,
  annullato,
});

describe("saldo e premi (5 € ogni 600 litri)", () => {
  it("599 L: niente premio, mancano 1 L", () => {
    const s = calcolaSaldo(r(300, 299), []);
    expect(s).toMatchObject({ litriDisponibili: 599, premiMaturati: 0, dirittoPremio: false, litriMancanti: 1 });
  });

  it("600 L: un premio da 5 €", () => {
    expect(calcolaSaldo(r(300, 300), [])).toMatchObject({ premiMaturati: 1, euroMaturati: 5, dirittoPremio: true, litriMancanti: 0 });
  });

  it("il cliente accumula: 1.300 L valgono 2 premi (10 €)", () => {
    expect(calcolaSaldo(r(650, 650), [])).toMatchObject({ premiMaturati: 2, euroMaturati: 10 });
    expect(riscossione(1300)).toEqual({ quantita: 2, euro: 10, litriRestanti: 100 });
  });

  it("dopo la riscossione restano i litri avanzati", () => {
    const s = calcolaSaldo(r(650, 650), [premio(1200)]);
    expect(s).toMatchObject({ litriDisponibili: 100, premiMaturati: 0, litriMancanti: 500, riscossioni: 1, euroRiscossi: 10 });
  });

  it("annullare un premio restituisce i suoi litri; i rifornimenti annullati non contano", () => {
    const s = calcolaSaldo([...r(400, 300), { litri: 100, annullato: true }], [premio(600, true)]);
    expect(s).toMatchObject({ litriTotali: 700, litriDisponibili: 700, premiMaturati: 1, riscossioni: 0 });
  });

  it("niente errori di arrotondamento sui decimali", () => {
    expect(calcolaSaldo(r(0.1, 0.2), []).litriDisponibili).toBe(0.3);
    expect(riscossione(600.01)).toEqual({ quantita: 1, euro: 5, litriRestanti: 0.01 });
  });

  it("il saldo non scende sotto zero (rifornimento annullato dopo un premio)", () => {
    const s = calcolaSaldo([{ litri: 600, annullato: true }], [premio(600)]);
    expect(s.litriDisponibili).toBe(0);
  });
});

describe("targa", () => {
  it("spazi, trattini e minuscole non contano", () => {
    expect(normalizzaTarga(" ab-123 cd ")).toBe("AB123CD");
  });
  it("formati strani: avviso, non blocco; troppo corta: errore", () => {
    expect(controllaTarga("ZH12345")).toMatchObject({ valida: true, avviso: expect.any(String) });
    expect(controllaTarga("A1")).toMatchObject({ valida: false });
  });
});

describe("litri", () => {
  it("virgola italiana, punto e 'L' finale", () => {
    expect([leggiLitri("45,5"), leggiLitri("45.50"), leggiLitri(" 40 L ")]).toEqual([45.5, 45.5, 40]);
  });
  it("rifiuta più di due decimali, migliaia e testo", () => {
    expect([leggiLitri("45,555"), leggiLitri("1.000,5"), leggiLitri("tanti")]).toEqual([null, null, null]);
  });
  it("tra 0 e 150 litri", () => {
    expect(schemaLitri.safeParse("0").success).toBe(false);
    expect(schemaLitri.safeParse("150").success).toBe(true);
    expect(schemaLitri.safeParse("150,01").success).toBe(false);
  });
});
