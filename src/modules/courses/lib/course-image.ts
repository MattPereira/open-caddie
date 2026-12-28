import { eq, or } from "drizzle-orm";

import { db } from "@/db";
import { courses } from "@/db/schema";
import { isVercelBlobUrl, safeDeleteBlob } from "@/lib/images/blob";

export async function deleteUnusedCourseImage(
  url: string | null | undefined,
): Promise<boolean> {
  if (!isVercelBlobUrl(url)) return true;
  if (!new URL(url).pathname.startsWith("/courses/")) return true;

  const [courseShowingIt] = await db
    .select({ id: courses.id })
    .from(courses)
    .where(or(eq(courses.imgUrl, url), eq(courses.scorecardImgUrl, url)))
    .limit(1);
  return courseShowingIt ? true : safeDeleteBlob(url);
}
