import { db } from "@/db";
import { managedApps } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { eq } from "drizzle-orm";
import { z } from "zod";

export const dynamic = "force-dynamic";

const patchAppSchema = z.object({
  isPinned: z.boolean().optional(),
  executableWindows: z.string().max(260).nullable().optional(),
  executableMac: z.string().max(260).nullable().optional(),
  executableLinux: z.string().max(260).nullable().optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureSeeded();
    const { id } = await context.params;
    const body = await req.json().catch(() => null);
    const parsed = patchAppSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json({ error: "Dados inválidos." }, { status: 400 });
    }

    const [existing] = await db
      .select()
      .from(managedApps)
      .where(eq(managedApps.id, id))
      .limit(1);
    if (!existing) {
      return Response.json({ error: "Programa não encontrado." }, { status: 404 });
    }

    const [updated] = await db
      .update(managedApps)
      .set({
        isPinned: parsed.data.isPinned ?? existing.isPinned,
        executableWindows:
          parsed.data.executableWindows !== undefined
            ? parsed.data.executableWindows
            : existing.executableWindows,
        executableMac:
          parsed.data.executableMac !== undefined
            ? parsed.data.executableMac
            : existing.executableMac,
        executableLinux:
          parsed.data.executableLinux !== undefined
            ? parsed.data.executableLinux
            : existing.executableLinux,
      })
      .where(eq(managedApps.id, id))
      .returning();

    return Response.json({ app: updated });
  } catch (err) {
    console.error("[PATCH /api/apps/[id]]", err);
    return Response.json({ error: "Erro ao atualizar programa." }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureSeeded();
    const { id } = await context.params;
    const [deleted] = await db
      .delete(managedApps)
      .where(eq(managedApps.id, id))
      .returning();
    if (!deleted) {
      return Response.json({ error: "Programa não encontrado." }, { status: 404 });
    }
    return Response.json({ ok: true });
  } catch (err) {
    console.error("[DELETE /api/apps/[id]]", err);
    return Response.json({ error: "Erro ao remover programa." }, { status: 500 });
  }
}
