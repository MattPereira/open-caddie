import { basename, extname } from "node:path";

export type RunName = {
  stamp: string;
  imageSlug: string;
  modelSlug: string;
};

const SEPARATOR = "__";
const EXTENSION = ".json";
const STAMP = /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z$/;
const MODEL_SLUG = /^[^_]+(?:_[^_]+)*$/;

export function slugify(text: string): string {
  return text.replace(/[^a-z0-9-_]+/gi, "_");
}

export function imageSlug(path: string): string {
  return slugify(basename(path, extname(path)));
}

function sortableStampOf(date: Date): string {
  return date.toISOString().replace(/[:.]/g, "-");
}

export function runFileName(run: {
  date: Date;
  imagePath: string;
  model: string;
}): string {
  const parts: RunName = {
    stamp: sortableStampOf(run.date),
    imageSlug: imageSlug(run.imagePath),
    modelSlug: slugify(run.model),
  };
  const fileName = `${[parts.stamp, parts.imageSlug, parts.modelSlug].join(SEPARATOR)}${EXTENSION}`;
  const parsed = parseRunFileName(fileName);
  if (
    parsed?.stamp !== parts.stamp ||
    parsed.imageSlug !== parts.imageSlug ||
    parsed.modelSlug !== parts.modelSlug
  ) {
    throw new Error(
      `Run file name "${fileName}" would not parse back: check the model id "${run.model}"`,
    );
  }
  return fileName;
}

export function parseRunFileName(fileName: string): RunName | null {
  if (!fileName.endsWith(EXTENSION)) return null;
  const name = fileName.slice(0, -EXTENSION.length);
  const first = name.indexOf(SEPARATOR);
  const last = name.lastIndexOf(SEPARATOR);
  if (first === -1 || last <= first) return null;
  const stamp = name.slice(0, first);
  const image = name.slice(first + SEPARATOR.length, last);
  const modelSlug = name.slice(last + SEPARATOR.length);
  if (!STAMP.test(stamp) || !MODEL_SLUG.test(modelSlug) || image === "") {
    return null;
  }
  return { stamp, imageSlug: image, modelSlug };
}

export function latestRunPerImage(fileNames: string[]): Map<string, string> {
  const latest = new Map<string, { stamp: string; fileName: string }>();
  for (const fileName of fileNames) {
    if (!fileName.endsWith(EXTENSION)) continue;
    const run = parseRunFileName(fileName);
    if (!run) {
      throw new Error(
        `Can't parse run file name "${fileName}": expected <stamp>__<image-slug>__<model-slug>.json`,
      );
    }
    const current = latest.get(run.imageSlug);
    if (!current || run.stamp > current.stamp) {
      latest.set(run.imageSlug, { stamp: run.stamp, fileName });
    }
  }
  return new Map([...latest].map(([slug, { fileName }]) => [slug, fileName]));
}
