/**
 * Controlli statici sul pannello del titolare: ogni azione verifica per prima
 * cosa che sia il titolare, e la chiave segreta si usa solo lì.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const RADICE = join(__dirname, "..", "..");
const azioni = readFileSync(join(RADICE, "src/app/titolare/azioni.ts"), "utf8");

function tutti(cartella: string): string[] {
  return readdirSync(cartella).flatMap((n) => {
    const p = join(cartella, n);
    return statSync(p).isDirectory() ? tutti(p) : /\.(ts|tsx)$/.test(n) ? [p] : [];
  });
}

describe("pannello del titolare", () => {
  it("ogni azione comincia controllando che sia il titolare", () => {
    const funzioni = [...azioni.matchAll(/export async function (\w+)\([^)]*\)[^{]*\{\n\s*(.+)/g)];
    expect(funzioni.length).toBeGreaterThanOrEqual(8);
    for (const [, nome, prima] of funzioni) {
      expect(prima, nome).toMatch(/^(const titolare = )?await richiediTitolare\(\);$/);
    }
  });

  it("il client con la chiave segreta si usa solo nelle azioni del titolare", () => {
    const usi = tutti(join(RADICE, "src"))
      .filter((f) => readFileSync(f, "utf8").includes("clientAmministratore("))
      .map((f) => relative(RADICE, f).replaceAll("\\", "/"))
      .sort();
    expect(usi).toEqual(["src/app/titolare/azioni.ts", "src/lib/server/admin.ts"]);
  });

  it("l'export CSV risponde 'non trovato' a chi non è titolare", () => {
    const route = readFileSync(join(RADICE, "src/app/titolare/export/[tipo]/route.ts"), "utf8");
    expect(route).toMatch(/if \(!utente \|\| utente\.ruolo !== "titolare"\) return new NextResponse\("Non trovato", \{ status: 404 \}\)/);
  });
});
