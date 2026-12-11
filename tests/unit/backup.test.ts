import { describe, expect, it } from "vitest";
import { confrontaBackup, type TabelleBackup } from "@/lib/dominio/backup";

const backup: TabelleBackup = {
  tessere: [
    { id: 1, targa: "AB123CD", punto_vendita_id: 1 },
    { id: 2, targa: "AB123CD", punto_vendita_id: 2 },
  ],
  rifornimenti: [
    { tessera_id: 1, litri: "650.00", annullato_il: null },
    { tessera_id: 1, litri: "650.00", annullato_il: null },
    { tessera_id: 1, litri: "80.00", annullato_il: "2026-12-01T10:00:00Z" },
    { tessera_id: 2, litri: "40.50", annullato_il: null },
  ],
  premi: [{ tessera_id: 1, litri_azzerati: "1200.00", euro: "10.00", annullato_il: null }],
};

describe("confrontaBackup", () => {
  it("dal backup si riottengono gli stessi saldi del database (avanzo dopo il premio compreso)", () => {
    const esito = confrontaBackup(backup, [
      { id: 1, targa: "AB123CD", punto_vendita: "Roma", litri_totali: "1300", litri_disponibili: "100", riscossioni: 1 },
      { id: 2, targa: "AB123CD", punto_vendita: "Ostia", litri_totali: "40.5", litri_disponibili: "40.5", riscossioni: 0 },
    ]);
    expect(esito).toEqual({ tessereControllate: 2, differenze: [], mancanti: [] });
  });

  it("segnala saldi diversi e tessere assenti dal backup", () => {
    const esito = confrontaBackup(backup, [
      { id: 1, targa: "AB123CD", punto_vendita: "Roma", litri_totali: "1380", litri_disponibili: "180", riscossioni: 1 },
      { id: 3, targa: "NUOVA01", punto_vendita: "Roma", litri_totali: "0", litri_disponibili: "0", riscossioni: 0 },
    ]);
    expect(esito.differenze).toEqual([expect.stringContaining("AB123CD (Roma)")]);
    expect(esito.mancanti).toEqual(["NUOVA01 (Roma)"]);
  });
});
