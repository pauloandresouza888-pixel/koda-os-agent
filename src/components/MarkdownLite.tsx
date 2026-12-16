"use client";

import { copyTextToClipboard } from "@/lib/download";
import { Check, Copy } from "lucide-react";
import { type ReactNode, useState } from "react";

function renderInline(text: string): ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith("**") && tok.endsWith("**") && tok.length > 4) {
      return (
        <strong key={i} className="font-semibold text-[#F4F4F5]">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    if (tok.startsWith("`") && tok.endsWith("`") && tok.length > 2) {
      return (
        <code
          key={i}
          className="rounded border border-[#262B36] bg-[#161920] px-1.5 py-0.5 font-mono text-[12px] text-[#34D399]"
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    if (tok.startsWith("*") && tok.endsWith("*") && tok.length > 2) {
      return (
        <em key={i} className="italic text-[#D4D4D8]">
          {tok.slice(1, -1)}
        </em>
      );
    }
    return <span key={i}>{tok}</span>;
  });
}

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="my-2.5 overflow-hidden rounded-xl border border-[#222630] bg-[#0B0D11]">
      <div className="flex items-center justify-between border-b border-[#222630] bg-[#12151B] px-3 py-1.5">
        <span className="font-mono text-[10.5px] uppercase tracking-wider text-[#71717A]">
          {lang || "code"}
        </span>
        <button
          type="button"
          onClick={async () => {
            const ok = await copyTextToClipboard(code);
            if (ok) {
              setCopied(true);
              setTimeout(() => setCopied(false), 1600);
            }
          }}
          className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-[#A1A1AA] hover:bg-[#1E222B] hover:text-white cursor-pointer"
        >
          {copied ? <Check className="h-3 w-3 text-[#10B981]" /> : <Copy className="h-3 w-3" />}
          <span>{copied ? "Copiado" : "Copiar"}</span>
        </button>
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-[12px] leading-relaxed text-[#E4E4E7]">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function MarkdownLite({ content }: { content: string }) {
  const segments = content.split(/(```[\w-]*\n[\s\S]*?```)/g);

  return (
    <div className="space-y-2 text-[14px] leading-[1.6] text-[#D4D4D8]">
      {segments.map((seg, idx) => {
        if (seg.startsWith("```") && seg.endsWith("```")) {
          const firstNl = seg.indexOf("\n");
          const lang = firstNl > 3 ? seg.slice(3, firstNl).trim() : "";
          const code = firstNl > 0 ? seg.slice(firstNl + 1, -3) : seg.slice(3, -3);
          return <CodeBlock key={idx} lang={lang} code={code} />;
        }

        const lines = seg.split("\n");
        const blocks: ReactNode[] = [];
        let listItems: string[] = [];

        const flushList = (keyBase: string) => {
          if (listItems.length === 0) return;
          blocks.push(
            <ul key={keyBase} className="my-1.5 space-y-1 pl-4 list-disc marker:text-[#10B981]">
              {listItems.map((li, j) => (
                <li key={j} className="text-[13.5px] leading-[1.55]">
                  {renderInline(li)}
                </li>
              ))}
            </ul>
          );
          listItems = [];
        };

        lines.forEach((rawLine, li) => {
          const line = rawLine.trim();
          if (!line) {
            flushList(`ul_${idx}_${li}`);
            return;
          }
          if (line.startsWith("- ") || line.startsWith("* ")) {
            listItems.push(line.slice(2));
            return;
          }
          flushList(`ul_${idx}_${li}`);
          if (line.startsWith("### ")) {
            blocks.push(
              <h4 key={li} className="pt-1 text-[13.5px] font-semibold text-[#F4F4F5]">
                {renderInline(line.slice(4))}
              </h4>
            );
          } else if (line.startsWith("## ")) {
            blocks.push(
              <h3 key={li} className="pt-1.5 text-[14.5px] font-semibold text-[#F4F4F5]">
                {renderInline(line.slice(3))}
              </h3>
            );
          } else {
            blocks.push(<p key={li}>{renderInline(line)}</p>);
          }
        });
        flushList(`ul_end_${idx}`);
        return <div key={idx}>{blocks}</div>;
      })}
    </div>
  );
}
