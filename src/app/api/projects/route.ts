import { db } from "@/db";
import { projects, workspaceFiles } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { newId } from "@/lib/crypto";
import { logAudit } from "@/lib/server-helpers";
import { asc } from "drizzle-orm";
import { z } from "zod";

export const dynamic = "force-dynamic";

const createProjectSchema = z.object({
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(260).optional(),
  category: z.enum(["blender", "roblox", "game", "code", "system"]).default("code"),
  localPath: z.string().trim().max(260).optional().nullable(),
});

export async function GET() {
  try {
    await ensureSeeded();
    const rows = await db.select().from(projects).orderBy(asc(projects.createdAt));
    return Response.json({
      projects: rows.map((p) => ({
        ...p,
        createdAt: p.createdAt.toISOString(),
        updatedAt: p.updatedAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error("[GET /api/projects]", err);
    return Response.json({ error: "Erro ao listar projetos." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    await ensureSeeded();
    const body = await req.json().catch(() => null);
    const parsed = createProjectSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        { error: "Dados do projeto inválidos.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const baseSlug =
      parsed.data.name
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || "projeto";
    const slug = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;
    const id = newId("proj");

    const [created] = await db
      .insert(projects)
      .values({
        id,
        name: parsed.data.name,
        slug,
        description:
          parsed.data.description || `Projeto ${parsed.data.category} gerenciado pelo KODA.`,
        category: parsed.data.category,
        localPath:
          parsed.data.localPath || `C:\\Users\\MeuPC\\KodaProjetos\\${parsed.data.name}`,
        isActive: false,
      })
      .returning();

    const readme = `# ${created.name}\n\n${created.description}\n\nCriado no **KODA OS Agent**.\n`;
    await db.insert(workspaceFiles).values({
      id: newId("file"),
      projectId: created.id,
      path: "README.md",
      language: "markdown",
      content: readme,
      sizeBytes: Buffer.byteLength(readme, "utf8"),
      updatedBy: "user",
    });

    await logAudit({
      action: "PROJETO_CRIADO",
      target: created.name,
      details: `Categoria: ${created.category}`,
    });

    return Response.json(
      {
        project: {
          ...created,
          fileCount: 1,
          createdAt: created.createdAt.toISOString(),
          updatedAt: created.updatedAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[POST /api/projects]", err);
    return Response.json({ error: "Erro ao criar projeto." }, { status: 500 });
  }
}
