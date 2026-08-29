import { afterEach, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { MAX_REFERENCE_IMAGES } from "../config/reference-images.ts";
import {
  collectReferenceInputs,
  referenceParts,
  stageReferenceInputs,
} from "./reference-images.ts";

const scratch: string[] = [];

afterEach(() => {
  for (const dir of scratch.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "procedura-reference-test-"));
  scratch.push(dir);
  return dir;
}

describe("reference image inputs", () => {
  test("prefers the array contract and deduplicates resolved paths", () => {
    const dir = tempDir();
    const first = join(dir, "front.png");
    const second = join(dir, "side.png");
    expect(collectReferenceInputs([first, first, second], join(dir, "legacy.png")))
      .toEqual([first, second]);
  });

  test("retains the legacy single-image contract", () => {
    const dir = tempDir();
    const legacy = join(dir, "legacy.png");
    expect(collectReferenceInputs(undefined, legacy)).toEqual([legacy]);
  });

  test("rejects a reference set beyond the provider-safe cap", () => {
    const dir = tempDir();
    const paths = Array.from(
      { length: MAX_REFERENCE_IMAGES + 1 },
      (_, index) => join(dir, `${index}.png`),
    );
    expect(() => collectReferenceInputs(paths)).toThrow("too many reference images");
  });

  test("stages the primary and supplementary images under stable names", () => {
    const dir = tempDir();
    const inputDir = join(dir, "inputs");
    const outputDir = join(dir, "run");
    mkdirSync(inputDir);
    mkdirSync(outputDir);
    const first = join(inputDir, "front.jpg");
    const second = join(inputDir, "side.webp");
    writeFileSync(first, "front");
    writeFileSync(second, "side");

    const staged = stageReferenceInputs({ outputDir, inputImages: [first, second] });

    expect(staged).toEqual([join(outputDir, "image.png"), join(outputDir, "image_ref2.png")]);
    expect(existsSync(staged[0]!)).toBe(true);
    expect(existsSync(staged[1]!)).toBe(true);
  });
});

describe("referenceParts", () => {
  test("marks the first of several images as authoritative", () => {
    const parts = referenceParts("Reference images", [
      { label: "primary", b64: "one" },
      { label: "right side", b64: "two" },
    ]);
    expect(parts).toHaveLength(5);
    expect(parts[0]).toEqual(expect.objectContaining({ kind: "text" }));
    expect((parts[0] as { text: string }).text).toContain("PRIMARY");
    expect(parts.filter((part) => part.kind === "image")).toHaveLength(2);
  });
});
