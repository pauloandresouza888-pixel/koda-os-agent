import { db } from "@/db";
import { agentRuns, threads, toolCalls } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { logAudit } from "@/lib/server-helpers";
import { inArray } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    await ensureSeeded();
    const now = new Date();

    const stoppedRuns = await db
      .update(agentRuns)
      .set({ status: "stopped", completedAt: now })
      .where(inArray(agentRuns.status, ["running", "awaiting_approval"]))
      .returning({ id: agentRuns.id });

    await db
      .update(toolCalls)
      .set({
        status: "cancelled",
        output: "Interrompido pela Parada de Emergência.",
        completedAt: now,
      })
      .where(
        inArray(toolCalls.status, [
          "pending",
          "awaiting_approval",
          "running",
          "dispatched",
        ])
      );

    await db
      .update(threads)
      .set({ status: "stopped", updatedAt: now })
      .where(inArray(threads.status, ["running", "awaiting_approval"]));

    await logAudit({
      action: "PARADA_DE_EMERGENCIA",
      actor: "user",
      riskLevel: "high",
      status: "stopped",
      details: `${stoppedRuns.length} execução(ões) interrompida(s) imediatamente.`,
    });

    return Response.json({ ok: true, stoppedCount: stoppedRuns.length });
  } catch (err) {
    console.error("[POST /api/runs/stop-all]", err);
    return Response.json(
      { error: "Erro ao acionar parada de emergência." },
      { status: 500 }
    );
  }
}
