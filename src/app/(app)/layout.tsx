import Link from "next/link";

import { PasskeyPrompt } from "@/components/features/passkey-prompt/passkey-prompt";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { HeaderWordmark } from "@/components/layout/header-wordmark";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { TimeZoneCookie } from "./_components/time-zone-cookie";
import { ViewingAsPlayerBanner } from "@/components/layout/viewing-as-player-banner";
import { Button } from "@/components/ui/button";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { displayName } from "@/modules/players";
import {
  getCurrentPlayer,
  getSignedInPlayer,
  isViewingAsPlayer,
} from "@/modules/players/server";
import { isBugReporter } from "@/modules/bug-reports/server";

export const dynamic = "force-dynamic";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const signedInPlayer = await getSignedInPlayer();
  const player = await getCurrentPlayer();
  const sidebarPlayer = signedInPlayer && {
    id: signedInPlayer.id,
    name: player ? displayName(player) : "Account",
    image: player?.image ?? null,
  };
  const canReportBugs = await isBugReporter(signedInPlayer?.id ?? null);

  const viewedPlayer = (await isViewingAsPlayer()) ? player : null;

  return (
    <SidebarProvider>
      <TimeZoneCookie />
      <PasskeyPrompt />
      <AppSidebar player={sidebarPlayer} canReportBugs={canReportBugs} />
      <SidebarInset>
        {viewedPlayer ? (
          <ViewingAsPlayerBanner
            playerId={viewedPlayer.id}
            name={displayName(viewedPlayer)}
          />
        ) : null}
        <header className="grid h-14 grid-cols-[1fr_auto_1fr] items-center gap-2 border-b px-3">
          <SidebarTrigger className="size-8 justify-self-start" />
          <HeaderWordmark />
          {signedInPlayer ? (
            <ThemeToggle className="-mr-1.5 size-11 justify-self-end" />
          ) : (
            <Button
              asChild
              variant="ghost"
              size="lg"
              className="justify-self-end"
            >
              <Link href="/login">Sign in</Link>
            </Button>
          )}
        </header>
        <div className="flex flex-1 flex-col">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}
