import { db } from "@/db";
import { threads } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { startAgentRun } from "@/lib/agent-engine";
import { getThreadDetail } from "@/lib/server-helpers";
import { eq } from "drizzle-orm";
import { z } from "zod";

export const dynamic = "force-dynamic";

const sendMessageSchema = z.object({
  prompt: z.string().trim().min(1).max(12_000),
  inputSource: z.enum(["text", "voice", "macro"]).default("text"),
  targetApp: z.string().trim().max(32).default("auto"),
  autonomyMode: z.enum(["ask", "semi", "auto"]).default("ask"),
  attachedFiles: z
    .array(z.object({ name: z.string().min(1).max(160), content: z.string().max(120_000) }))
    .max(5)
    .optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureSeeded();
    const { id } = await context.params;
    const [thread] = await db
      .select()
      .from(threads)
      .where(eq(threads.id, id))
      .limit(1);
    if (!thread) {
      return Response.json({ error: "Tarefa não encontrada." }, { status: 404 });
    }

    const body = await req.json().catch(() => null);
    const parsed = sendMessageSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json({ error: "Mensagem inválida." }, { status: 400 });
    }

    await startAgentRun({
      threadId: thread.id,
      projectId: thread.projectId,
      prompt: parsed.data.prompt,
      inputSource: parsed.data.inputSource,
      targetApp: parsed.data.targetApp,
      autonomyMode: parsed.data.autonomyMode,
      attachedFiles: parsed.data.attachedFiles,
    });

    const detail = await getThreadDetail(thread.id);
    return Response.json(detail);
  } catch (err) {
    console.error("[POST /api/threads/[id]/messages]", err);
    return Response.json({ error: "Erro ao processar comando." }, { status: 500 });
  }
}
