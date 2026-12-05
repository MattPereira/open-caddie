import { SkinsContent } from "@/components/features/scores/skins-content";
import type { StrokeIndexHole, NetScoringRound } from "@/modules/rounds/server";
import { TabsContent } from "@/components/ui/tabs";

export function SkinsTabContent({
  rounds,
  holes,
}: {
  rounds: NetScoringRound[];
  holes: StrokeIndexHole[];
}) {
  return (
    <TabsContent value="skins" className="flex flex-col gap-5">
      <SkinsContent rounds={rounds} holes={holes} />
    </TabsContent>
  );
}
