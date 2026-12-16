import { db } from "@/db";
import { workspaceFiles } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { detectLanguage, sanitizeWorkspacePath } from "@/lib/diff";
import { eq } from "drizzle-orm";
import { z } from "zod";

export const dynamic = "force-dynamic";

const patchFileSchema = z.object({
  content: z.string().max(400_000).optional(),
  path: z.string().trim().min(1).max(200).optional(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureSeeded();
    const { id } = await context.params;
    const [file] = await db
      .select()
      .from(workspaceFiles)
      .where(eq(workspaceFiles.id, id))
      .limit(1);
    if (!file) {
      return Response.json({ error: "Arquivo não encontrado." }, { status: 404 });
    }
    return Response.json({
      file: {
        ...file,
        createdAt: file.createdAt.toISOString(),
        updatedAt: file.updatedAt.toISOString(),
      },
    });
  } catch (err) {
    console.error("[GET /api/files/[id]]", err);
    return Response.json({ error: "Erro ao ler arquivo." }, { status: 500 });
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
    const parsed = patchFileSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json({ error: "Dados inválidos." }, { status: 400 });
    }

    const [existing] = await db
      .select()
      .from(workspaceFiles)
      .where(eq(workspaceFiles.id, id))
      .limit(1);
    if (!existing) {
      return Response.json({ error: "Arquivo não encontrado." }, { status: 404 });
    }

    const nextPath = parsed.data.path
      ? sanitizeWorkspacePath(parsed.data.path)
      : existing.path;
    const nextContent =
      parsed.data.content !== undefined ? parsed.data.content : existing.content;

    const [updated] = await db
      .update(workspaceFiles)
      .set({
        path: nextPath,
        language: detectLanguage(nextPath),
        previousContent:
          parsed.data.content !== undefined && parsed.data.content !== existing.content
            ? existing.content
            : existing.previousContent,
        content: nextContent,
        sizeBytes: Buffer.byteLength(nextContent, "utf8"),
        updatedBy: "user",
        updatedAt: new Date(),
      })
      .where(eq(workspaceFiles.id, id))
      .returning();

    return Response.json({
      file: {
        ...updated,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      },
    });
  } catch (err) {
    console.error("[PATCH /api/files/[id]]", err);
    return Response.json({ error: "Erro ao atualizar arquivo." }, { status: 500 });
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
      .delete(workspaceFiles)
      .where(eq(workspaceFiles.id, id))
      .returning();
    if (!deleted) {
      return Response.json({ error: "Arquivo não encontrado." }, { status: 404 });
    }
    return Response.json({ ok: true });
  } catch (err) {
    console.error("[DELETE /api/files/[id]]", err);
    return Response.json({ error: "Erro ao remover arquivo." }, { status: 500 });
  }
}
