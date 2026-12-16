import { db } from "@/db";
import { agentRuns, threads, toolCalls } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { advanceAgentRun } from "@/lib/agent-engine";
import { getThreadDetail, logAudit } from "@/lib/server-helpers";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

export const dynamic = "force-dynamic";

const approveSchema = z.object({
  decision: z.enum(["approve", "reject"]),
  toolCallId: z.string().optional(),
  approveAll: z.boolean().default(false),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureSeeded();
    const { id: runId } = await context.params;
    const [run] = await db
      .select()
      .from(agentRuns)
      .where(eq(agentRuns.id, runId))
      .limit(1);
    if (!run) {
      return Response.json({ error: "Execução não encontrada." }, { status: 404 });
    }

    const body = await req.json().catch(() => null);
    const parsed = approveSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json({ error: "Decisão inválida." }, { status: 400 });
    }

    const { decision, toolCallId, approveAll } = parsed.data;

    if (decision === "reject") {
      if (toolCallId) {
        await db
          .update(toolCalls)
          .set({
            status: "rejected",
            output: "Etapa recusada pelo usuário.",
            completedAt: new Date(),
          })
          .where(and(eq(toolCalls.id, toolCallId), eq(toolCalls.runId, runId)));
      }
      await db
        .update(toolCalls)
        .set({ status: "cancelled" })
        .where(and(eq(toolCalls.runId, runId), eq(toolCalls.status, "pending")));
      await db
        .update(agentRuns)
        .set({ status: "stopped", completedAt: new Date() })
        .where(eq(agentRuns.id, runId));
      await db
        .update(threads)
        .set({ status: "stopped", updatedAt: new Date() })
        .where(eq(threads.id, run.threadId));

      await logAudit({
        action: "ETAPA_RECUSADA",
        target: toolCallId || runId,
        riskLevel: "medium",
        status: "rejected",
      });

      const detail = await getThreadDetail(run.threadId);
      return Response.json(detail);
    }

    // Approve!
    let targetId = toolCallId;
    if (!targetId && !approveAll) {
      const [waiting] = await db
        .select()
        .from(toolCalls)
        .where(
          and(eq(toolCalls.runId, runId), eq(toolCalls.status, "awaiting_approval"))
        )
        .limit(1);
      targetId = waiting?.id;
    }

    await logAudit({
      action: approveAll ? "TAREFA_APROVADA_COMPLETA" : "ETAPA_APROVADA",
      target: targetId || runId,
      riskLevel: "medium",
      status: "ok",
    });

    await advanceAgentRun(runId, {
      approveAll,
      approvedToolCallId: targetId,
    });

    const detail = await getThreadDetail(run.threadId);
    return Response.json(detail);
  } catch (err) {
    console.error("[POST /api/runs/[id]/approve]", err);
    return Response.json({ error: "Erro ao processar aprovação." }, { status: 500 });
  }
}
