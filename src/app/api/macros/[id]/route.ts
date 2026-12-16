import { db } from "@/db";
import { macros } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";

export const dynamic = "force-dynamic";

const patchMacroSchema = z.object({
  isFavorite: z.boolean().optional(),
  incrementRun: z.boolean().optional(),
  name: z.string().trim().min(2).max(60).optional(),
  voiceTrigger: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().min(2).max(240).optional(),
  promptTemplate: z.string().trim().min(4).max(2000).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureSeeded();
    const { id } = await context.params;
    const body = await req.json().catch(() => null);
    const parsed = patchMacroSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json({ error: "Dados inválidos." }, { status: 400 });
    }

    const [existing] = await db
      .select()
      .from(macros)
      .where(eq(macros.id, id))
      .limit(1);
    if (!existing) {
      return Response.json({ error: "Automação não encontrada." }, { status: 404 });
    }

    const [updated] = await db
      .update(macros)
      .set({
        isFavorite: parsed.data.isFavorite ?? existing.isFavorite,
        name: parsed.data.name ?? existing.name,
        voiceTrigger: parsed.data.voiceTrigger
          ? parsed.data.voiceTrigger.toLowerCase()
          : existing.voiceTrigger,
        description: parsed.data.description ?? existing.description,
        promptTemplate: parsed.data.promptTemplate ?? existing.promptTemplate,
        runCount: parsed.data.incrementRun
          ? sql`${macros.runCount} + 1`
          : existing.runCount,
        lastRunAt: parsed.data.incrementRun ? new Date() : existing.lastRunAt,
      })
      .where(eq(macros.id, id))
      .returning();

    return Response.json({
      macro: {
        ...updated,
        lastRunAt: updated.lastRunAt ? updated.lastRunAt.toISOString() : null,
      },
    });
  } catch (err) {
    console.error("[PATCH /api/macros/[id]]", err);
    return Response.json({ error: "Erro ao atualizar automação." }, { status: 500 });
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
      .delete(macros)
      .where(eq(macros.id, id))
      .returning();
    if (!deleted) {
      return Response.json({ error: "Automação não encontrada." }, { status: 404 });
    }
    return Response.json({ ok: true });
  } catch (err) {
    console.error("[DELETE /api/macros/[id]]", err);
    return Response.json({ error: "Erro ao remover automação." }, { status: 500 });
  }
}
