import { copyFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";

import type { CanonicalPart } from "@harness/template/llm/protocol";

import { MAX_REFERENCE_IMAGES } from "../config/reference-images.ts";
import { loadImageBase64 } from "../imagegen/resize.ts";

export interface LoadedReferenceImage {
  label: string;
  b64: string;
}

/** Prefer the new array contract while retaining the legacy single-image API. */
export function collectReferenceInputs(
  inputImages?: readonly string[],
  inputImage?: string,
): string[] {
  const candidates = inputImages?.length ? inputImages : inputImage ? [inputImage] : [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const candidate of candidates) {
    if (!candidate.trim()) continue;
    const absolute = resolve(candidate);
    if (seen.has(absolute)) continue;
    seen.add(absolute);
    result.push(absolute);
  }
  if (result.length > MAX_REFERENCE_IMAGES) {
    throw new Error(
      `too many reference images (${result.length}); maximum is ${MAX_REFERENCE_IMAGES}`,
    );
  }
  return result;
}

/**
 * Copy supplied references into stable run-local names. The first image keeps
 * the historical image.png contract used by refine and paint.
 */
export function stageReferenceInputs(opts: {
  outputDir: string;
  inputImages?: readonly string[];
  inputImage?: string;
}): string[] {
  const outputDir = resolve(opts.outputDir);
  return collectReferenceInputs(opts.inputImages, opts.inputImage).map((source, index) => {
    if (!existsSync(source)) throw new Error(`inputImage not found: ${source}`);
    const target = join(outputDir, index === 0 ? "image.png" : `image_ref${index + 1}.png`);
    if (resolve(target) !== source) copyFileSync(source, target);
    return target;
  });
}

export function loadReferenceImages(
  paths: readonly string[],
  maxSize: number,
  labels?: readonly string[],
): LoadedReferenceImage[] {
  return paths.map((path, index) => ({
    label: labels?.[index] ?? (index === 0 ? "primary" : `supplementary view ${index + 1}`),
    b64: loadImageBase64(path, maxSize),
  }));
}

/** Build the canonical multimodal block shared by both draft modes. */
export function referenceParts(
  header: string,
  references: readonly LoadedReferenceImage[],
): CanonicalPart[] {
  if (references.length === 0) return [];
  if (references.length === 1) {
    return [
      { kind: "text", text: `${header}:` },
      { kind: "image", data: references[0]!.b64, mimeType: "image/png" },
    ];
  }
  const parts: CanonicalPart[] = [{
    kind: "text",
    text:
      `${header} - ${references.length} views. View 1 is the PRIMARY, authoritative ` +
      "reference; the remaining images are supplementary viewpoints of the same object:",
  }];
  references.forEach((reference, index) => {
    parts.push({
      kind: "text",
      text: index === 0
        ? `view ${index + 1} (primary):`
        : `view ${index + 1} (${reference.label}):`,
    });
    parts.push({ kind: "image", data: reference.b64, mimeType: "image/png" });
  });
  return parts;
}
