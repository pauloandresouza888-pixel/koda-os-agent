import { db } from "@/db";
import { bridgeDevices, toolCalls } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { generateBridgeToken, newId } from "@/lib/crypto";
import { logAudit, serializeBridgeDevice } from "@/lib/server-helpers";
import { asc, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";

export const dynamic = "force-dynamic";

const createDeviceSchema = z.object({
  name: z.string().trim().min(2).max(60),
});

export async function GET() {
  try {
    await ensureSeeded();
    const [devices, jobs] = await Promise.all([
      db
        .select()
        .from(bridgeDevices)
        .where(eq(bridgeDevices.isRevoked, false))
        .orderBy(desc(bridgeDevices.lastSeenAt), asc(bridgeDevices.createdAt)),
      db
        .select()
        .from(toolCalls)
        .where(
          inArray(toolCalls.status, [
            "dispatched",
            "running",
            "awaiting_approval",
            "completed",
            "failed",
          ])
        )
        .orderBy(desc(toolCalls.createdAt))
        .limit(25),
    ]);

    return Response.json({
      devices: devices.map(serializeBridgeDevice),
      recentJobs: jobs.map((j) => ({
        id: j.id,
        runId: j.runId,
        threadId: j.threadId,
        toolName: j.toolName,
        category: j.category,
        title: j.title,
        status: j.status,
        riskLevel: j.riskLevel,
        durationMs: j.durationMs,
        createdAt: j.createdAt.toISOString(),
        completedAt: j.completedAt ? j.completedAt.toISOString() : null,
      })),
    });
  } catch (err) {
    console.error("[GET /api/bridge/devices]", err);
    return Response.json(
      { error: "Erro ao carregar dispositivos da Ponte Local." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    await ensureSeeded();
    const body = await req.json().catch(() => null);
    const parsed = createDeviceSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json({ error: "Nome do dispositivo inválido." }, { status: 400 });
    }

    const pair = generateBridgeToken();
    const [created] = await db
      .insert(bridgeDevices)
      .values({
        id: newId("dev"),
        name: parsed.data.name,
        hostname: "aguardando-conexao",
        os: "Windows / macOS / Linux",
        tokenHash: pair.hash,
        tokenEncrypted: pair.encrypted,
        tokenPrefix: pair.prefix,
      })
      .returning();

    await logAudit({
      action: "BRIDGE_DISPOSITIVO_CRIADO",
      target: created.name,
      riskLevel: "medium",
      details: `Novo token ${pair.prefix} gerado.`,
    });

    return Response.json(
      {
        device: serializeBridgeDevice(created),
        oneTimeToken: pair.token,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[POST /api/bridge/devices]", err);
    return Response.json(
      { error: "Erro ao criar dispositivo." },
      { status: 500 }
    );
  }
}
