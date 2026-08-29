import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { MAX_REFERENCE_IMAGES } from "../../src/config/reference-images.ts";
import { validateUploadedReferencePaths } from "./references.ts";

const roots: string[] = [];

function fixture(count = 2): string {
  const root = join(tmpdir(), `procedura-references-${crypto.randomUUID()}`);
  roots.push(root);
  mkdirSync(join(root, "_uploads"), { recursive: true });
  for (let i = 1; i <= count; i++) writeFileSync(join(root, "_uploads", `${i}.png`), "image");
  return root;
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe("validateUploadedReferencePaths", () => {
  test("accepts multiple uploaded files and preserves primary order", () => {
    const root = fixture();
    expect(validateUploadedReferencePaths(root, undefined, ["_uploads/2.png", "_uploads/1.png"])).toEqual({
      ok: true,
      paths: ["_uploads/2.png", "_uploads/1.png"],
    });
  });

  test("keeps legacy imagePath compatibility and deduplicates", () => {
    const root = fixture();
    expect(validateUploadedReferencePaths(root, "_uploads/1.png", ["_uploads/1.png", "_uploads/2.png"])).toEqual({
      ok: true,
      paths: ["_uploads/1.png", "_uploads/2.png"],
    });
  });

  test("rejects traversal, missing files, non-arrays, and excess images", () => {
    const root = fixture(MAX_REFERENCE_IMAGES + 1);
    expect(validateUploadedReferencePaths(root, undefined, "_uploads/1.png").ok).toBe(false);
    expect(validateUploadedReferencePaths(root, undefined, ["_uploads/../secret.png"]).ok).toBe(false);
    expect(validateUploadedReferencePaths(root, undefined, ["_uploads/missing.png"]).ok).toBe(false);
    const tooMany = Array.from({ length: MAX_REFERENCE_IMAGES + 1 }, (_, i) => `_uploads/${i + 1}.png`);
    expect(validateUploadedReferencePaths(root, undefined, tooMany)).toEqual({
      ok: false,
      error: `too many reference images (max ${MAX_REFERENCE_IMAGES})`,
    });
  });
});
