import { existsSync } from "node:fs";
import { MAX_REFERENCE_IMAGES } from "../../src/config/reference-images.ts";
import { safeJoin } from "./safe.ts";

type ValidReferences = { ok: true; paths: string[] };
type InvalidReferences = { ok: false; error: string };

/** Validate uploaded-reference paths before they cross into a generation job. */
export function validateUploadedReferencePaths(
  root: string,
  imagePath: unknown,
  imagePaths: unknown,
): ValidReferences | InvalidReferences {
  if (imagePaths !== undefined && !Array.isArray(imagePaths)) {
    return { ok: false, error: "imagePaths must be an array" };
  }

  const candidates: unknown[] = [];
  if (imagePath !== undefined) candidates.push(imagePath);
  if (Array.isArray(imagePaths)) candidates.push(...imagePaths);

  const paths: string[] = [];
  const seen = new Set<string>();
  for (const candidate of candidates) {
    if (typeof candidate !== "string" || !candidate.trim()) {
      return { ok: false, error: "each image path must reference a file returned by /api/upload" };
    }
    const rel = candidate.trim().replace(/^[/\\]+/, "");
    if (seen.has(rel)) continue;
    const abs = safeJoin(root, rel);
    if (!abs || !rel.startsWith("_uploads/") || rel.slice(9).includes("/") || !existsSync(abs)) {
      return { ok: false, error: "each image path must reference a file returned by /api/upload" };
    }
    seen.add(rel);
    paths.push(rel);
  }

  if (paths.length > MAX_REFERENCE_IMAGES) {
    return { ok: false, error: `too many reference images (max ${MAX_REFERENCE_IMAGES})` };
  }
  return { ok: true, paths };
}
