"use client";

import { computeLineDiff } from "@/lib/diff";
import { useMemo } from "react";

export function DiffViewer({
  filePath,
  beforeText,
  afterText,
}: {
  filePath: string;
  beforeText: string | null | undefined;
  afterText: string;
}) {
  const lines = useMemo(
    () => computeLineDiff(beforeText, afterText),
    [beforeText, afterText]
  );

  const stats = useMemo(() => {
    let adds = 0;
    let removes = 0;
    for (const l of lines) {
      if (l.type === "add") adds++;
      if (l.type === "remove") removes++;
    }
    return { adds, removes };
  }, [lines]);

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#09090B]">
      <div className="flex items-center justify-between border-b border-[#222630] bg-[#12151B] px-3 py-1.5 font-mono text-[11px]">
        <span className="truncate text-[#A1A1AA]">{filePath}</span>
        <span className="flex shrink-0 items-center gap-2 tabular-nums">
          <span className="text-[#34D399]">+{stats.adds}</span>
          <span className="text-[#F87171]">-{stats.removes}</span>
        </span>
      </div>
      <div className="flex-1 overflow-auto font-mono text-[11.5px] leading-[1.55]">
        {lines.map((line, i) => (
          <div
            key={i}
            className={`flex whitespace-pre px-2 ${
              line.type === "add"
                ? "bg-[#10B981]/12 text-[#D1FAE5]"
                : line.type === "remove"
                ? "bg-[#EF4444]/12 text-[#FEE2E2]"
                : "text-[#A1A1AA]"
            }`}
          >
            <span className="w-8 shrink-0 select-none pr-2 text-right text-[#52525B] tabular-nums">
              {line.oldLine ?? ""}
            </span>
            <span className="w-8 shrink-0 select-none pr-2 text-right text-[#52525B] tabular-nums">
              {line.newLine ?? ""}
            </span>
            <span
              className={`w-4 shrink-0 select-none font-semibold ${
                line.type === "add"
                  ? "text-[#10B981]"
                  : line.type === "remove"
                  ? "text-[#EF4444]"
                  : "text-[#3F3F46]"
              }`}
            >
              {line.type === "add" ? "+" : line.type === "remove" ? "-" : " "}
            </span>
            <span className="min-w-0 flex-1">{line.content || " "}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
