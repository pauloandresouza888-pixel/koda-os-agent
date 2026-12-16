"use client";

import { Box, Eye, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type Vec3 = [number, number, number];

function rotatePoint([x, y, z]: Vec3, rx: number, ry: number): Vec3 {
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const x1 = x * cy - z * sy;
  const z1 = x * sy + z * cy;
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const y2 = y * cx - z1 * sx;
  const z2 = y * sx + z1 * cx;
  return [x1, y2, z2];
}

function boxEdges(
  cx: number,
  cy: number,
  cz: number,
  sx: number,
  sy: number,
  sz: number,
  color: string
): Array<{ a: Vec3; b: Vec3; color: string }> {
  const hx = sx / 2;
  const hy = sy / 2;
  const hz = sz / 2;
  const v: Vec3[] = [
    [cx - hx, cy - hy, cz - hz],
    [cx + hx, cy - hy, cz - hz],
    [cx + hx, cy + hy, cz - hz],
    [cx - hx, cy + hy, cz - hz],
    [cx - hx, cy - hy, cz + hz],
    [cx + hx, cy - hy, cz + hz],
    [cx + hx, cy + hy, cz + hz],
    [cx - hx, cy + hy, cz + hz],
  ];
  const pairs = [
    [0, 1], [1, 2], [2, 3], [3, 0],
    [4, 5], [5, 6], [6, 7], [7, 4],
    [0, 4], [1, 5], [2, 6], [3, 7],
  ];
  return pairs.map(([i, j]) => ({ a: v[i], b: v[j], color }));
}

export function BlenderViewport({ scriptName }: { scriptName?: string }) {
  const [mode, setMode] = useState<"render" | "wireframe">("render");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rotRef = useRef({ rx: 0.35, ry: -0.65, dragging: false, lx: 0, ly: 0 });

  useEffect(() => {
    if (mode !== "wireframe") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const edges = [
      // Katana blade (tilted feel)
      ...boxEdges(0, 0.72, 0, 0.08, 1.55, 0.16, "#94A3B8"),
      // Emissive edge
      ...boxEdges(0, 0.72, 0.095, 0.03, 1.5, 0.03, "#10B981"),
      // Tsuba guard
      ...boxEdges(0, -0.06, 0, 0.34, 0.06, 0.34, "#E2E8F0"),
      // Hilt
      ...boxEdges(0, -0.36, 0, 0.12, 0.56, 0.16, "#64748B"),
      // LED rings
      ...boxEdges(0, -0.22, 0, 0.145, 0.025, 0.185, "#10B981"),
      ...boxEdges(0, -0.38, 0, 0.145, 0.025, 0.185, "#10B981"),
      ...boxEdges(0, -0.52, 0, 0.145, 0.025, 0.185, "#10B981"),
    ];

    let raf = 0;
    const draw = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "#111318";
      ctx.fillRect(0, 0, w, h);

      if (!rotRef.current.dragging) {
        rotRef.current.ry += 0.008;
      }

      const { rx, ry } = rotRef.current;
      const fov = Math.min(w, h) * 0.95;
      const dist = 3.2;

      const project = (pt: Vec3): [number, number] => {
        const [x, y, z] = rotatePoint(pt, rx, ry);
        const s = fov / (dist + z);
        return [w / 2 + x * s, h / 2 - y * s];
      };

      // Perspective floor grid
      ctx.lineWidth = 1;
      for (let g = -4; g <= 4; g++) {
        ctx.strokeStyle = g === 0 ? "rgba(59,130,246,0.38)" : "rgba(63,63,70,0.32)";
        const [x1, y1] = project([g * 0.4, -0.78, -1.6]);
        const [x2, y2] = project([g * 0.4, -0.78, 1.6]);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        ctx.strokeStyle = g === 0 ? "rgba(239,68,68,0.38)" : "rgba(63,63,70,0.32)";
        const [x3, y3] = project([-1.6, -0.78, g * 0.4]);
        const [x4, y4] = project([1.6, -0.78, g * 0.4]);
        ctx.beginPath();
        ctx.moveTo(x3, y3);
        ctx.lineTo(x4, y4);
        ctx.stroke();
      }

      // Wireframe edges
      ctx.lineWidth = 1.35;
      for (const e of edges) {
        const [x1, y1] = project(e.a);
        const [x2, y2] = project(e.b);
        ctx.strokeStyle = e.color;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }

      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [mode]);

  return (
    <div className="flex flex-col gap-3">
      <div className="relative overflow-hidden rounded-xl border border-[#222630] bg-[#111318] aspect-[4/3]">
        {mode === "render" ? (
          <img
            src="/images/preview-blender-viewport.png"
            alt="Prévia do viewport Blender 3D"
            className="h-full w-full object-cover"
          />
        ) : (
          <canvas
            ref={canvasRef}
            onPointerDown={(e) => {
              rotRef.current.dragging = true;
              rotRef.current.lx = e.clientX;
              rotRef.current.ly = e.clientY;
            }}
            onPointerMove={(e) => {
              if (!rotRef.current.dragging) return;
              const dx = e.clientX - rotRef.current.lx;
              const dy = e.clientY - rotRef.current.ly;
              rotRef.current.ry += dx * 0.01;
              rotRef.current.rx = Math.max(-1.2, Math.min(1.2, rotRef.current.rx + dy * 0.01));
              rotRef.current.lx = e.clientX;
              rotRef.current.ly = e.clientY;
            }}
            onPointerUp={() => (rotRef.current.dragging = false)}
            onPointerLeave={() => (rotRef.current.dragging = false)}
            className="h-full w-full cursor-grab active:cursor-grabbing"
          />
        )}

        {/* Top-left subtle Blender overlay */}
        <div className="pointer-events-none absolute left-2.5 top-2.5 rounded-md border border-white/10 bg-[#09090B]/75 px-2 py-1 font-mono text-[10px] text-[#D4D4D8] backdrop-blur-xs">
          <span className="text-[#EA7600]">●</span> Blender 4.x ·{" "}
          {mode === "render" ? "EEVEE Next" : "Wireframe Interativo"}
        </div>

        {/* Bottom-right mode toggle */}
        <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1 rounded-lg border border-[#2B3140] bg-[#09090B]/85 p-0.5 backdrop-blur-xs">
          <button
            type="button"
            onClick={() => setMode("render")}
            className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium cursor-pointer ${
              mode === "render"
                ? "bg-[#262B36] text-white"
                : "text-[#A1A1AA] hover:text-white"
            }`}
          >
            <Eye className="h-3 w-3" />
            <span>Render</span>
          </button>
          <button
            type="button"
            onClick={() => setMode("wireframe")}
            className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium cursor-pointer ${
              mode === "wireframe"
                ? "bg-[#262B36] text-white"
                : "text-[#A1A1AA] hover:text-white"
            }`}
          >
            <Box className="h-3 w-3" />
            <span>3D Malha</span>
          </button>
          {mode === "wireframe" && (
            <button
              type="button"
              onClick={() => {
                rotRef.current.rx = 0.35;
                rotRef.current.ry = -0.65;
              }}
              className="rounded-md p-1 text-[#A1A1AA] hover:bg-[#1E222B] hover:text-white cursor-pointer"
              title="Resetar câmera"
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 font-mono text-[11px]">
        <div className="rounded-lg border border-[#222630] bg-[#161920] px-2.5 py-2">
          <span className="block text-[10px] text-[#71717A]">OBJETOS</span>
          <span className="font-semibold text-[#F4F4F5] tabular-nums">7 malhas</span>
        </div>
        <div className="rounded-lg border border-[#222630] bg-[#161920] px-2.5 py-2">
          <span className="block text-[10px] text-[#71717A]">MATERIAIS</span>
          <span className="font-semibold text-[#F4F4F5] tabular-nums">3 PBR</span>
        </div>
        <div className="rounded-lg border border-[#222630] bg-[#161920] px-2.5 py-2">
          <span className="block text-[10px] text-[#71717A]">SAÍDA</span>
          <span className="font-semibold text-[#10B981]">.FBX</span>
        </div>
      </div>

      {scriptName && (
        <p className="text-[11.5px] leading-relaxed text-[#71717A]">
          {mode === "wireframe"
            ? "Arraste para orbitar a malha 3D. "
            : "Referência visual de render. "}
          Script ativo:{" "}
          <span className="font-mono text-[#A1A1AA]">{scriptName}</span>. Com a
          Ponte Local ativa, o KODA abre o Blender real e executa o{" "}
          <span className="font-mono text-[#A1A1AA]">bpy</span> diretamente.
        </p>
      )}
    </div>
  );
}
