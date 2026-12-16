import { db } from "@/db";
import { appSettings } from "@/db/schema";
import { encryptSecret, maskApiKey } from "@/lib/crypto";
import {
  getActiveSettingsRow,
  logAudit,
  serializeSettings,
} from "@/lib/server-helpers";
import { eq } from "drizzle-orm";
import { z } from "zod";

export const dynamic = "force-dynamic";

const permValue = z.enum(["allow", "ask", "deny"]);

const patchSettingsSchema = z.object({
  aiProvider: z
    .enum(["builtin", "openai", "anthropic", "gemini", "openrouter", "ollama"])
    .optional(),
  aiModel: z.string().trim().min(1).max(100).optional(),
  apiKey: z.string().max(400).optional(),
  clearApiKey: z.boolean().optional(),
  ollamaUrl: z.string().trim().url().max(200).optional(),
  defaultAutonomy: z.enum(["ask", "semi", "auto"]).optional(),
  voiceEnabled: z.boolean().optional(),
  voiceAutoSend: z.boolean().optional(),
  voiceTtsReply: z.boolean().optional(),
  voiceWakeWord: z.string().trim().min(2).max(40).optional(),
  voiceLanguage: z.string().trim().min(2).max(16).optional(),
  permissions: z
    .object({
      filesRead: permValue,
      filesWrite: permValue,
      filesDelete: permValue,
      terminal: permValue,
      appsLaunch: permValue,
      blenderScript: permValue,
      robloxSync: permValue,
      guiControl: permValue,
      screenCapture: permValue,
    })
    .optional(),
});

export async function GET() {
  try {
    const row = await getActiveSettingsRow();
    return Response.json({ settings: serializeSettings(row) });
  } catch (err) {
    console.error("[GET /api/settings]", err);
    return Response.json(
      { error: "Erro ao carregar configurações." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const current = await getActiveSettingsRow();
    const body = await req.json().catch(() => null);
    const parsed = patchSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        { error: "Configurações inválidas.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const d = parsed.data;
    let apiKeyEncrypted = current.apiKeyEncrypted;
    let apiKeyMasked = current.apiKeyMasked;

    if (d.clearApiKey) {
      apiKeyEncrypted = null;
      apiKeyMasked = null;
    } else if (d.apiKey && d.apiKey.trim().length > 0) {
      apiKeyEncrypted = encryptSecret(d.apiKey.trim());
      apiKeyMasked = maskApiKey(d.apiKey.trim());
    }

    const [updated] = await db
      .update(appSettings)
      .set({
        aiProvider: d.aiProvider ?? current.aiProvider,
        aiModel: d.aiModel ?? current.aiModel,
        apiKeyEncrypted,
        apiKeyMasked,
        ollamaUrl: d.ollamaUrl ?? current.ollamaUrl,
        defaultAutonomy: d.defaultAutonomy ?? current.defaultAutonomy,
        voiceEnabled: d.voiceEnabled ?? current.voiceEnabled,
        voiceAutoSend: d.voiceAutoSend ?? current.voiceAutoSend,
        voiceTtsReply: d.voiceTtsReply ?? current.voiceTtsReply,
        voiceWakeWord: d.voiceWakeWord
          ? d.voiceWakeWord.toLowerCase()
          : current.voiceWakeWord,
        voiceLanguage: d.voiceLanguage ?? current.voiceLanguage,
        permissions: d.permissions ?? current.permissions,
        updatedAt: new Date(),
      })
      .where(eq(appSettings.id, "default"))
      .returning();

    await logAudit({
      action: "CONFIGURACOES_ATUALIZADAS",
      target: updated.aiProvider,
      riskLevel: d.apiKey || d.permissions ? "medium" : "low",
      details: `Provedor: ${updated.aiProvider} (${updated.aiModel})`,
    });

    return Response.json({ settings: serializeSettings(updated) });
  } catch (err) {
    console.error("[PATCH /api/settings]", err);
    return Response.json(
      { error: "Erro ao salvar configurações." },
      { status: 500 }
    );
  }
}
