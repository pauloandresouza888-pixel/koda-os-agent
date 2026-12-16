import { AgentWorkbench } from "@/components/AgentWorkbench";
import { Suspense } from "react";

export const dynamic = "force-dynamic";

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 items-center justify-center bg-[#09090B] text-[13px] text-[#71717A]">
          Inicializando KODA OS Agent...
        </div>
      }
    >
      <AgentWorkbench />
    </Suspense>
  );
}
