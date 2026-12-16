import { db } from "@/db";
import { workspaceFiles } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { newId } from "@/lib/crypto";
import { detectLanguage, sanitizeWorkspacePath } from "@/lib/diff";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";

export const dynamic = "force-dynamic";

const createFileSchema = z.object({
  projectId: z.string().min(1),
  path: z.string().trim().min(1).max(200),
  content: z.string().max(400_000).default(""),
});

export async function GET(req: Request) {
  try {
    await ensureSeeded();
    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get("projectId");
    if (!projectId) {
      return Response.json({ error: "projectId obrigatório." }, { status: 400 });
    }
    const rows = await db
      .select()
      .from(workspaceFiles)
      .where(eq(workspaceFiles.projectId, projectId))
      .orderBy(asc(workspaceFiles.path));
    return Response.json({
      files: rows.map((f) => ({
        ...f,
        createdAt: f.createdAt.toISOString(),
        updatedAt: f.updatedAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error("[GET /api/files]", err);
    return Response.json({ error: "Erro ao listar arquivos." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    await ensureSeeded();
    const body = await req.json().catch(() => null);
    const parsed = createFileSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json({ error: "Dados do arquivo inválidos." }, { status: 400 });
    }

    const safePath = sanitizeWorkspacePath(parsed.data.path);
    const language = detectLanguage(safePath);
    const sizeBytes = Buffer.byteLength(parsed.data.content, "utf8");

    const [existing] = await db
      .select()
      .from(workspaceFiles)
      .where(
        and(
          eq(workspaceFiles.projectId, parsed.data.projectId),
          eq(workspaceFiles.path, safePath)
        )
      )
      .limit(1);

    if (existing) {
      const [updated] = await db
        .update(workspaceFiles)
        .set({
          previousContent: existing.content,
          content: parsed.data.content,
          language,
          sizeBytes,
          updatedBy: "user",
          updatedAt: new Date(),
        })
        .where(eq(workspaceFiles.id, existing.id))
        .returning();
      return Response.json({
        file: {
          ...updated,
          createdAt: updated.createdAt.toISOString(),
          updatedAt: updated.updatedAt.toISOString(),
        },
      });
    }

    const [created] = await db
      .insert(workspaceFiles)
      .values({
        id: newId("file"),
        projectId: parsed.data.projectId,
        path: safePath,
        language,
        content: parsed.data.content,
        sizeBytes,
        updatedBy: "user",
      })
      .returning();

    return Response.json(
      {
        file: {
          ...created,
          createdAt: created.createdAt.toISOString(),
          updatedAt: created.updatedAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[POST /api/files]", err);
    return Response.json({ error: "Erro ao salvar arquivo." }, { status: 500 });
  }
}
