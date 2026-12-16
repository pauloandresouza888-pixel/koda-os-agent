import { collectRepoFiles } from "@/lib/repo-files";
import { createZipArchive } from "@/lib/zip";
import fs from "node:fs";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const files = collectRepoFiles({ includeWorkflow: true });
    const entries = files.map((f) => ({
      name: `koda-os-agent/${f.relativePath}`,
      content: new Uint8Array(fs.readFileSync(f.absolutePath)),
    }));
    const zipBytes = createZipArchive(entries);

    return new Response(Buffer.from(zipBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="koda-os-agent.zip"',
        "Content-Length": String(zipBytes.byteLength),
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    console.error("[GET /api/export/project.zip]", err);
    return Response.json(
      { error: "Erro ao gerar ZIP completo do projeto." },
      { status: 500 }
    );
  }
}
