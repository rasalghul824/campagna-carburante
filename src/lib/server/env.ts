import "server-only";
import { z } from "zod";

/**
 * Variabili d'ambiente SEGRETE: lette solo sul server.
 * Il file importa "server-only", quindi se per errore venisse importato
 * da un componente del browser la compilazione si ferma.
 */
const schemaEnvServer = z.object({
  // Serve al pannello del titolare per creare i profili (dalla Fase 4) e agli script.
  SUPABASE_SECRET_KEY: z.string().min(20).optional(),
});

export type EnvServer = z.infer<typeof schemaEnvServer>;

export function envServer(): EnvServer {
  return schemaEnvServer.parse({
    SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY || undefined,
  });
}
