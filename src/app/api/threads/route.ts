import { db } from "@/db";
import { projects, threads } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { startAgentRun } from "@/lib/agent-engine";
import { newId } from "@/lib/crypto";
import { getThreadDetail } from "@/lib/server-helpers";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";

export const dynamic = "force-dynamic";

const createThreadSchema = z.object({
  projectId: z.string().min(1),
  title: z.string().trim().max(120).optional(),
  prompt: z.string().trim().min(1).max(12_000).optional(),
  inputSource: z.enum(["text", "voice", "macro"]).default("text"),
  targetApp: z.string().trim().max(32).default("auto"),
  autonomyMode: z.enum(["ask", "semi", "auto"]).default("ask"),
  attachedFiles: z
    .array(z.object({ name: z.string().min(1).max(160), content: z.string().max(120_000) }))
    .max(5)
    .optional(),
});

export async function GET() {
  try {
    await ensureSeeded();
    const rows = await db
      .select()
      .from(threads)
      .orderBy(desc(threads.updatedAt))
      .limit(50);
    return Response.json({
      threads: rows.map((t) => ({
        ...t,
        createdAt: t.createdAt.toISOString(),
        updatedAt: t.updatedAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error("[GET /api/threads]", err);
    return Response.json({ error: "Erro ao listar tarefas." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    await ensureSeeded();
    const body = await req.json().catch(() => null);
    const parsed = createThreadSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        { error: "Dados inválidos para criar tarefa." },
        { status: 400 }
      );
    }

    const [proj] = await db
      .select()
      .from(projects)
      .where(eq(projects.id, parsed.data.projectId))
      .limit(1);
    if (!proj) {
      return Response.json({ error: "Projeto não encontrado." }, { status: 404 });
    }

    const rawTitle =
      parsed.data.title ||
      (parsed.data.prompt
        ? parsed.data.prompt.slice(0, 62) + (parsed.data.prompt.length > 62 ? "…" : "")
        : "Nova tarefa");

    const threadId = newId("thr");
    await db.insert(threads).values({
      id: threadId,
      projectId: proj.id,
      title: rawTitle,
      status: "idle",
      targetApp: parsed.data.targetApp,
      autonomyMode: parsed.data.autonomyMode,
      executionMode: "sandbox",
    });

    if (parsed.data.prompt) {
      await startAgentRun({
        threadId,
        projectId: proj.id,
        prompt: parsed.data.prompt,
        inputSource: parsed.data.inputSource,
        targetApp: parsed.data.targetApp,
        autonomyMode: parsed.data.autonomyMode,
        attachedFiles: parsed.data.attachedFiles,
      });
    }

    const detail = await getThreadDetail(threadId);
    return Response.json(detail, { status: 201 });
  } catch (err) {
    console.error("[POST /api/threads]", err);
    return Response.json({ error: "Erro ao criar tarefa." }, { status: 500 });
  }
}
