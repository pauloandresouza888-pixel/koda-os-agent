import { db } from "@/db";
import { bridgeDevices, toolCalls } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { authenticateBridgeRequest } from "@/lib/server-helpers";
import { asc, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    await ensureSeeded();
    const device = await authenticateBridgeRequest(req);
    if (!device) {
      return Response.json({ error: "Não autorizado." }, { status: 401 });
    }

    await db
      .update(bridgeDevices)
      .set({ lastSeenAt: new Date() })
      .where(eq(bridgeDevices.id, device.id));

    const [next] = await db
      .select()
      .from(toolCalls)
      .where(eq(toolCalls.status, "dispatched"))
      .orderBy(asc(toolCalls.createdAt))
      .limit(1);

    if (!next) {
      return Response.json({ job: null });
    }

    await db
      .update(toolCalls)
      .set({ status: "running", startedAt: new Date() })
      .where(eq(toolCalls.id, next.id));

    return Response.json({
      job: {
        id: next.id,
        runId: next.runId,
        toolName: next.toolName,
        title: next.title,
        args: next.args,
      },
    });
  } catch (err) {
    console.error("[GET /api/bridge/next-job]", err);
    return Response.json({ error: "Erro ao consultar fila." }, { status: 500 });
  }
}
