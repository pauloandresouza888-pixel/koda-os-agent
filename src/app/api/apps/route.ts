import { db } from "@/db";
import { managedApps } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { newId } from "@/lib/crypto";
import { logAudit } from "@/lib/server-helpers";
import { asc, desc } from "drizzle-orm";
import { z } from "zod";

export const dynamic = "force-dynamic";

const createAppSchema = z.object({
  name: z.string().trim().min(2).max(60),
  category: z
    .enum(["3d", "gamedev", "code", "browser", "media", "system", "custom"])
    .default("custom"),
  description: z.string().trim().min(2).max(240),
  executableWindows: z.string().trim().max(260).optional().nullable(),
  executableMac: z.string().trim().max(260).optional().nullable(),
  executableLinux: z.string().trim().max(260).optional().nullable(),
  bridgeCapability: z.string().trim().max(100).default("Abertura + automação GUI"),
  accentColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .default("#10B981"),
});

export async function GET() {
  try {
    await ensureSeeded();
    const rows = await db
      .select()
      .from(managedApps)
      .orderBy(desc(managedApps.isPinned), asc(managedApps.name));
    return Response.json({ apps: rows });
  } catch (err) {
    console.error("[GET /api/apps]", err);
    return Response.json({ error: "Erro ao listar programas." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    await ensureSeeded();
    const body = await req.json().catch(() => null);
    const parsed = createAppSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json({ error: "Dados do programa inválidos." }, { status: 400 });
    }

    const baseSlug =
      parsed.data.name
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || "app";
    const slug = `${baseSlug}-${Math.random().toString(36).slice(2, 5)}`;

    const [created] = await db
      .insert(managedApps)
      .values({
        id: newId("app"),
        slug,
        name: parsed.data.name,
        category: parsed.data.category,
        description: parsed.data.description,
        executableWindows: parsed.data.executableWindows || null,
        executableMac: parsed.data.executableMac || null,
        executableLinux: parsed.data.executableLinux || null,
        bridgeCapability: parsed.data.bridgeCapability,
        accentColor: parsed.data.accentColor,
        iconKey: "box",
        isPinned: true,
        quickPrompts: [`Abrir ${parsed.data.name} no meu notebook`],
      })
      .returning();

    await logAudit({
      action: "PROGRAMA_ADICIONADO",
      target: created.name,
    });

    return Response.json({ app: created }, { status: 201 });
  } catch (err) {
    console.error("[POST /api/apps]", err);
    return Response.json({ error: "Erro ao cadastrar programa." }, { status: 500 });
  }
}
