import { db } from "@/db";
import { bridgeDevices } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { decryptSecret, generateBridgeToken } from "@/lib/crypto";
import { logAudit, serializeBridgeDevice } from "@/lib/server-helpers";
import { eq } from "drizzle-orm";
import { z } from "zod";

export const dynamic = "force-dynamic";

const patchDeviceSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  rotateToken: z.boolean().optional(),
  revealToken: z.boolean().optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureSeeded();
    const { id } = await context.params;
    const [existing] = await db
      .select()
      .from(bridgeDevices)
      .where(eq(bridgeDevices.id, id))
      .limit(1);
    if (!existing || existing.isRevoked) {
      return Response.json({ error: "Dispositivo não encontrado." }, { status: 404 });
    }

    const body = await req.json().catch(() => null);
    const parsed = patchDeviceSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json({ error: "Dados inválidos." }, { status: 400 });
    }

    if (parsed.data.revealToken) {
      const token = decryptSecret(existing.tokenEncrypted);
      return Response.json({ device: serializeBridgeDevice(existing), token });
    }

    if (parsed.data.rotateToken) {
      const pair = generateBridgeToken();
      const [updated] = await db
        .update(bridgeDevices)
        .set({
          tokenHash: pair.hash,
          tokenEncrypted: pair.encrypted,
          tokenPrefix: pair.prefix,
          name: parsed.data.name ?? existing.name,
        })
        .where(eq(bridgeDevices.id, id))
        .returning();

      await logAudit({
        action: "BRIDGE_TOKEN_ROTACIONADO",
        target: updated.name,
        riskLevel: "medium",
        details: `Token atualizado para ${pair.prefix}.`,
      });

      return Response.json({
        device: serializeBridgeDevice(updated),
        token: pair.token,
      });
    }

    const [updated] = await db
      .update(bridgeDevices)
      .set({ name: parsed.data.name ?? existing.name })
      .where(eq(bridgeDevices.id, id))
      .returning();

    return Response.json({ device: serializeBridgeDevice(updated) });
  } catch (err) {
    console.error("[PATCH /api/bridge/devices/[id]]", err);
    return Response.json(
      { error: "Erro ao atualizar dispositivo." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureSeeded();
    const { id } = await context.params;
    const [updated] = await db
      .update(bridgeDevices)
      .set({ isRevoked: true })
      .where(eq(bridgeDevices.id, id))
      .returning();
    if (!updated) {
      return Response.json({ error: "Dispositivo não encontrado." }, { status: 404 });
    }

    await logAudit({
      action: "BRIDGE_DISPOSITIVO_REVOGADO",
      target: updated.name,
      riskLevel: "high",
    });

    return Response.json({ ok: true });
  } catch (err) {
    console.error("[DELETE /api/bridge/devices/[id]]", err);
    return Response.json(
      { error: "Erro ao revogar dispositivo." },
      { status: 500 }
    );
  }
}
