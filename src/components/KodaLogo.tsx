"use client";

import {
  Box,
  Code2,
  Cpu,
  Gamepad2,
  Globe,
  Layers,
  MessageSquare,
  Terminal,
  Video,
} from "lucide-react";

export function KodaMark({ className = "w-6 h-6" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="1"
        y="1"
        width="26"
        height="26"
        rx="7"
        fill="#161920"
        stroke="#2B3140"
        strokeWidth="1.25"
      />
      <path
        d="M9.5 8.25V19.75"
        stroke="#F4F4F5"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path
        d="M18.25 8.5L12.2 14L18.5 19.5"
        stroke="#10B981"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="19.5" cy="14" r="1.4" fill="#F4F4F5" />
    </svg>
  );
}

export function AppGlyph({
  iconKey,
  className = "w-4 h-4",
  color,
}: {
  iconKey: string;
  className?: string;
  color?: string;
}) {
  const style = color ? { color } : undefined;
  switch (iconKey) {
    case "box":
    case "blender":
      return <Box className={className} style={style} strokeWidth={1.75} />;
    case "gamepad":
    case "roblox":
    case "game":
      return <Gamepad2 className={className} style={style} strokeWidth={1.75} />;
    case "code":
    case "vscode":
      return <Code2 className={className} style={style} strokeWidth={1.75} />;
    case "cpu":
    case "godot":
      return <Cpu className={className} style={style} strokeWidth={1.75} />;
    case "layers":
    case "unity":
      return <Layers className={className} style={style} strokeWidth={1.75} />;
    case "terminal":
    case "system":
      return <Terminal className={className} style={style} strokeWidth={1.75} />;
    case "globe":
      return <Globe className={className} style={style} strokeWidth={1.75} />;
    case "video":
      return <Video className={className} style={style} strokeWidth={1.75} />;
    case "message":
      return <MessageSquare className={className} style={style} strokeWidth={1.75} />;
    default:
      return <Box className={className} style={style} strokeWidth={1.75} />;
  }
}

export function categoryAccent(category: string): string {
  switch (category) {
    case "blender":
    case "3d":
      return "#EA7600";
    case "roblox":
      return "#00A2FF";
    case "game":
    case "gamedev":
      return "#10B981";
    case "terminal":
    case "system":
      return "#10B981";
    case "code":
      return "#3B82F6";
    case "gui":
    case "apps":
      return "#F59E0B";
    default:
      return "#A1A1AA";
  }
}
