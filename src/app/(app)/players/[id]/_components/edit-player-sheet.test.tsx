import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

import type { ImageUploadField } from "@/components/generic/image-upload-field";
import { EditPlayerSheet } from "./edit-player-sheet";

const pathPrefixes = vi.hoisted(() => [] as string[]);

vi.mock("@/components/generic/image-upload-field", () => ({
  ImageUploadField: ({
    pathPrefix,
  }: Parameters<typeof ImageUploadField>[0]) => {
    pathPrefixes.push(pathPrefix);
    return null;
  },
}));
vi.mock("@/components/ui/sheet", () => {
  const Passthrough = ({ children }: { children?: ReactNode }) => children;
  return {
    Sheet: Passthrough,
    SheetClose: Passthrough,
    SheetContent: Passthrough,
    SheetDescription: Passthrough,
    SheetFooter: Passthrough,
    SheetHeader: Passthrough,
    SheetTitle: Passthrough,
  };
});
vi.mock("../../actions", () => ({
  deletePlayer: vi.fn(),
  updatePlayer: vi.fn(),
}));

it("uploads a Player's photo to their id folder, even when they have a username", () => {
  renderToStaticMarkup(
    createElement(EditPlayerSheet, {
      player: {
        id: "player-id",
        email: "ann@example.com",
        firstName: "Ann",
        lastName: "Lee",
        username: "ann-lee",
        image: null,
        platformAdmin: false,
      },
      open: true,
      onOpenChange: vi.fn(),
      canManagePlayers: false,
    }),
  );

  expect(pathPrefixes).toEqual(["users/player-id"]);
});
