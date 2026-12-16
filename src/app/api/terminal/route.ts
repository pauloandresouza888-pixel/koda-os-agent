import { db } from "@/db";
import { workspaceFiles } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { getOnlineBridgeDevice } from "@/lib/server-helpers";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";

export const dynamic = "force-dynamic";

const termSchema = z.object({
  projectId: z.string().min(1),
  command: z.string().trim().min(1).max(300),
});

export async function POST(req: Request) {
  try {
    await ensureSeeded();
    const body = await req.json().catch(() => null);
    const parsed = termSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json({ error: "Comando inválido." }, { status: 400 });
    }

    const { projectId, command } = parsed.data;
    const parts = command.split(/\s+/);
    const cmd = parts[0].toLowerCase();
    const arg = parts.slice(1).join(" ").trim();
    const bridge = await getOnlineBridgeDevice();

    if (cmd === "help") {
      return Response.json({
        output:
          "Comandos disponíveis no Console KODA (Sandbox):\n  ls / dir            Lista arquivos do projeto atual\n  tree                Exibe árvore de arquivos\n  cat <arquivo>       Mostra conteúdo de um arquivo\n  status              Mostra status da Ponte Local e workspace\n  clear               Limpa o console\n\nPara executar PowerShell/Bash/Blender/Git reais no seu notebook, peça no chat do Agente com a Ponte Local conectada.",
      });
    }

    if (cmd === "status") {
      return Response.json({
        output: bridge
          ? `Ponte Local: ONLINE (${bridge.hostname} · ${bridge.os})\nCPU: ${bridge.cpuPercent}% | RAM: ${bridge.ramPercent}% | Apps: ${bridge.detectedApps.length}`
          : "Ponte Local: OFFLINE (Modo Sandbox ativo)\nBaixe e execute koda_bridge.py na aba 'Ponte do PC' para controlar seu notebook.",
      });
    }

    if (cmd === "ls" || cmd === "dir" || cmd === "tree") {
      const files = await db
        .select()
        .from(workspaceFiles)
        .where(eq(workspaceFiles.projectId, projectId))
        .orderBy(asc(workspaceFiles.path));
      if (files.length === 0) return Response.json({ output: "(vazio)" });
      if (cmd === "tree") {
        return Response.json({
          output: ".\n" + files.map((f, i) => `${i === files.length - 1 ? "└── " : "├── "}${f.path}`).join("\n"),
        });
      }
      return Response.json({
        output: files
          .map((f) => `${String(f.sizeBytes).padStart(7)} B   ${f.path}`)
          .join("\n"),
      });
    }

    if (cmd === "cat" || cmd === "type") {
      if (!arg) return Response.json({ output: "Uso: cat <caminho-do-arquivo>" });
      const files = await db
        .select()
        .from(workspaceFiles)
        .where(eq(workspaceFiles.projectId, projectId));
      const found = files.find(
        (f) => f.path === arg || f.path.endsWith(`/${arg}`)
      );
      if (!found) return Response.json({ output: `Arquivo não encontrado: ${arg}` });
      return Response.json({ output: found.content.slice(0, 8000) });
    }

    return Response.json({
      output: `[SANDBOX] '${command}' não é um comando embutido do console web.\nPor segurança, comandos de sistema rodam com aprovação no chat do Agente ou via koda_bridge.py conectado ao seu notebook.`,
    });
  } catch (err) {
    console.error("[POST /api/terminal]", err);
    return Response.json({ error: "Erro no console." }, { status: 500 });
  }
}
