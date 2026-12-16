import { db } from "@/db";
import { projects } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { eq, ne } from "drizzle-orm";
import { z } from "zod";

export const dynamic = "force-dynamic";

const patchProjectSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  description: z.string().trim().max(260).optional(),
  localPath: z.string().trim().max(260).nullable().optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureSeeded();
    const { id } = await context.params;
    const body = await req.json().catch(() => null);
    const parsed = patchProjectSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json({ error: "Dados inválidos." }, { status: 400 });
    }

    const [existing] = await db
      .select()
      .from(projects)
      .where(eq(projects.id, id))
      .limit(1);
    if (!existing) {
      return Response.json({ error: "Projeto não encontrado." }, { status: 404 });
    }

    if (parsed.data.isActive) {
      await db.update(projects).set({ isActive: false }).where(ne(projects.id, id));
    }

    const [updated] = await db
      .update(projects)
      .set({
        name: parsed.data.name ?? existing.name,
        description: parsed.data.description ?? existing.description,
        localPath:
          parsed.data.localPath !== undefined
            ? parsed.data.localPath
            : existing.localPath,
        isActive: parsed.data.isActive ?? existing.isActive,
        updatedAt: new Date(),
      })
      .where(eq(projects.id, id))
      .returning();

    return Response.json({
      project: {
        ...updated,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      },
    });
  } catch (err) {
    console.error("[PATCH /api/projects/[id]]", err);
    return Response.json({ error: "Erro ao atualizar projeto." }, { status: 500 });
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
      .delete(projects)
      .where(eq(projects.id, id))
      .returning();
    if (!deleted) {
      return Response.json({ error: "Projeto não encontrado." }, { status: 404 });
    }
    return Response.json({ ok: true });
  } catch (err) {
    console.error("[DELETE /api/projects/[id]]", err);
    return Response.json({ error: "Erro ao excluir projeto." }, { status: 500 });
  }
}
