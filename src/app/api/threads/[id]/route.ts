import { db } from "@/db";
import { threads } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { getThreadDetail } from "@/lib/server-helpers";
import { eq } from "drizzle-orm";
import { z } from "zod";

export const dynamic = "force-dynamic";

const patchThreadSchema = z.object({
  title: z.string().trim().min(1).max(120),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const detail = await getThreadDetail(id);
    if (!detail) {
      return Response.json({ error: "Tarefa não encontrada." }, { status: 404 });
    }
    return Response.json(detail);
  } catch (err) {
    console.error("[GET /api/threads/[id]]", err);
    return Response.json({ error: "Erro ao carregar tarefa." }, { status: 500 });
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureSeeded();
    const { id } = await context.params;
    const body = await req.json().catch(() => null);
    const parsed = patchThreadSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json({ error: "Título inválido." }, { status: 400 });
    }
    const [updated] = await db
      .update(threads)
      .set({ title: parsed.data.title, updatedAt: new Date() })
      .where(eq(threads.id, id))
      .returning();
    if (!updated) {
      return Response.json({ error: "Tarefa não encontrada." }, { status: 404 });
    }
    return Response.json({
      thread: {
        ...updated,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      },
    });
  } catch (err) {
    console.error("[PATCH /api/threads/[id]]", err);
    return Response.json({ error: "Erro ao renomear tarefa." }, { status: 500 });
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
      .delete(threads)
      .where(eq(threads.id, id))
      .returning();
    if (!deleted) {
      return Response.json({ error: "Tarefa não encontrada." }, { status: 404 });
    }
    return Response.json({ ok: true });
  } catch (err) {
    console.error("[DELETE /api/threads/[id]]", err);
    return Response.json({ error: "Erro ao excluir tarefa." }, { status: 500 });
  }
}
