const MAX_USERNAME_LEN = 20;

export function slugify(first: string, last: string): string {
  const combined = `${first}-${last}`.toLowerCase();
  return combined
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_USERNAME_LEN);
}

export function usernameCandidate(base: string, attempt: number): string {
  if (attempt === 0) return base;
  const suffix = `-${attempt + 1}`;
  const maxBase = MAX_USERNAME_LEN - suffix.length;
  return base.slice(0, maxBase).replace(/-+$/, "") + suffix;
}

const DRAFT_UPLOAD_FOLDER_NAME =
  /^draft-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isDraftUploadFolderName(name: string | null): boolean {
  return name !== null && DRAFT_UPLOAD_FOLDER_NAME.test(name);
}
