import { db } from "@/db";
import { agentRuns, bridgeDevices, threads, toolCalls } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { advanceAgentRun } from "@/lib/agent-engine";
import { authenticateBridgeRequest, logAudit } from "@/lib/server-helpers";
import { eq } from "drizzle-orm";
import { z } from "zod";

export const dynamic = "force-dynamic";

const resultSchema = z.object({
  toolCallId: z.string().min(1),
  ok: z.boolean(),
  output: z.string().max(60_000).default(""),
  durationMs: z.number().int().min(0).max(600_000).optional(),
  screenshot: z.string().max(1_500_000).nullable().optional(),
});

export async function POST(req: Request) {
  try {
    await ensureSeeded();
    const device = await authenticateBridgeRequest(req);
    if (!device) {
      return Response.json({ error: "Não autorizado." }, { status: 401 });
    }

    const body = await req.json().catch(() => null);
    const parsed = resultSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json({ error: "Resultado inválido." }, { status: 400 });
    }

    const { toolCallId, ok, output, durationMs, screenshot } = parsed.data;
    const [tc] = await db
      .select()
      .from(toolCalls)
      .where(eq(toolCalls.id, toolCallId))
      .limit(1);
    if (!tc) {
      return Response.json({ error: "Tarefa não encontrada." }, { status: 404 });
    }

    await db
      .update(toolCalls)
      .set({
        status: ok ? "completed" : "failed",
        output,
        durationMs: durationMs ?? 0,
        completedAt: new Date(),
      })
      .where(eq(toolCalls.id, tc.id));

    if (screenshot && screenshot.startsWith("data:image/")) {
      await db
        .update(bridgeDevices)
        .set({ latestScreenshot: screenshot, lastSeenAt: new Date() })
        .where(eq(bridgeDevices.id, device.id));
    }

    await logAudit({
      action: ok ? "BRIDGE_JOB_OK" : "BRIDGE_JOB_ERRO",
      actor: "bridge",
      target: `${device.hostname} · ${tc.toolName}`,
      riskLevel: tc.riskLevel,
      status: ok ? "ok" : "failed",
      details: output.slice(0, 220),
    });

    if (ok) {
      await advanceAgentRun(tc.runId);
    } else {
      await db
        .update(agentRuns)
        .set({ status: "failed", error: output.slice(0, 500), completedAt: new Date() })
        .where(eq(agentRuns.id, tc.runId));
      await db
        .update(threads)
        .set({ status: "failed", updatedAt: new Date() })
        .where(eq(threads.id, tc.threadId));
    }

    return Response.json({ ok: true });
  } catch (err) {
    console.error("[POST /api/bridge/job-result]", err);
    return Response.json({ error: "Erro ao registrar resultado." }, { status: 500 });
  }
}
