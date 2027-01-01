import { UrlTabs } from "@/components/generic/url-tabs";
import { TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export const PLAYERS_TAB = "players";

const TABS = ["days", PLAYERS_TAB];

export function RequestTabs({
  days,
  players,
}: {
  days: React.ReactNode;
  players: React.ReactNode;
}) {
  return (
    <UrlTabs defaultValue="days" values={TABS} className="flex-1 gap-6">
      <TabsList size="lg" className="w-full">
        <TabsTrigger value="days">Days</TabsTrigger>
        <TabsTrigger value={PLAYERS_TAB}>Players</TabsTrigger>
      </TabsList>
      <TabsContent
        value="days"
        forceMount
        className="flex flex-col gap-6 text-lg data-[state=inactive]:hidden"
      >
        {days}
      </TabsContent>
      <TabsContent value={PLAYERS_TAB} className="flex flex-col gap-6 text-lg">
        {players}
      </TabsContent>
    </UrlTabs>
  );
}
