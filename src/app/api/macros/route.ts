import { db } from "@/db";
import { macros } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { newId } from "@/lib/crypto";
import { asc, desc } from "drizzle-orm";
import { z } from "zod";

export const dynamic = "force-dynamic";

const createMacroSchema = z.object({
  name: z.string().trim().min(2).max(60),
  voiceTrigger: z.string().trim().min(2).max(80),
  description: z.string().trim().min(2).max(240),
  category: z
    .enum(["gamedev", "3d", "roblox", "produtividade", "sistema"])
    .default("produtividade"),
  promptTemplate: z.string().trim().min(4).max(2000),
  targetApp: z.string().trim().max(32).default("auto"),
  stepsPreview: z.array(z.string().max(100)).max(8).default([]),
});

export async function GET() {
  try {
    await ensureSeeded();
    const rows = await db
      .select()
      .from(macros)
      .orderBy(desc(macros.isFavorite), desc(macros.runCount), asc(macros.name));
    return Response.json({
      macros: rows.map((m) => ({
        ...m,
        lastRunAt: m.lastRunAt ? m.lastRunAt.toISOString() : null,
      })),
    });
  } catch (err) {
    console.error("[GET /api/macros]", err);
    return Response.json({ error: "Erro ao listar automações." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    await ensureSeeded();
    const body = await req.json().catch(() => null);
    const parsed = createMacroSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json({ error: "Dados da automação inválidos." }, { status: 400 });
    }

    const [created] = await db
      .insert(macros)
      .values({
        id: newId("macro"),
        name: parsed.data.name,
        voiceTrigger: parsed.data.voiceTrigger.toLowerCase(),
        description: parsed.data.description,
        category: parsed.data.category,
        promptTemplate: parsed.data.promptTemplate,
        targetApp: parsed.data.targetApp,
        stepsPreview:
          parsed.data.stepsPreview.length > 0
            ? parsed.data.stepsPreview
            : ["Analisar comando", "Executar etapas no KODA"],
      })
      .returning();

    return Response.json(
      {
        macro: {
          ...created,
          lastRunAt: null,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[POST /api/macros]", err);
    return Response.json({ error: "Erro ao criar automação." }, { status: 500 });
  }
}
