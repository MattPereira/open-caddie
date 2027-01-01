import { UrlTabs } from "@/components/generic/url-tabs";
import { TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export const MANAGE_TAB = "manage";

export type RequestTab = {
  value: string;
  label: string;
  content: React.ReactNode;
  keepsUnsavedWork?: boolean;
};

export function RequestTabs({ tabs }: { tabs: [RequestTab, ...RequestTab[]] }) {
  const [first, ...others] = tabs;
  if (others.length === 0) return first.content;

  return (
    <UrlTabs
      defaultValue={first.value}
      values={tabs.map((tab) => tab.value)}
      className="flex-1 gap-6"
    >
      <TabsList size="lg" className="w-full">
        {tabs.map((tab) => (
          <TabsTrigger key={tab.value} value={tab.value}>
            {tab.label}
          </TabsTrigger>
        ))}
      </TabsList>
      {tabs.map((tab) => (
        <TabsContent
          key={tab.value}
          value={tab.value}
          forceMount={tab.keepsUnsavedWork ? true : undefined}
          className="flex flex-col gap-6 text-lg data-[state=inactive]:hidden"
        >
          {tab.content}
        </TabsContent>
      ))}
    </UrlTabs>
  );
}
