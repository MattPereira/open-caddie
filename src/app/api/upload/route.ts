import { NextResponse } from "next/server";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";

import { getImageUploadMaxBytes } from "@/lib/images/upload-limits";
import { getCourseEditAccess } from "@/modules/courses/server";
import {
  getImageUploadPermission,
  getSignedInPlayer,
} from "@/modules/players/server";

const ALLOWED_CONTENT_TYPES = ["image/jpeg", "image/png", "image/webp"];

export async function POST(request: Request): Promise<NextResponse> {
  const body = (await request.json()) as HandleUploadBody;

  try {
    const jsonResponse = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        const actor = await getSignedInPlayer();
        if (!actor) {
          throw new Error("Unauthorized");
        }

        const permission = await getImageUploadPermission(
          actor.id,
          pathname,
          getCourseEditAccess,
        );
        if (permission === "invalid-path") {
          throw new Error("Invalid upload path");
        }
        if (permission === "forbidden") {
          throw new Error("Forbidden");
        }

        return {
          allowedContentTypes: ALLOWED_CONTENT_TYPES,
          maximumSizeInBytes: getImageUploadMaxBytes(pathname),
          addRandomSuffix: true,
        };
      },
    });

    return NextResponse.json(jsonResponse);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Upload failed";
    const status =
      message === "Unauthorized" ? 401 : message === "Forbidden" ? 403 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
