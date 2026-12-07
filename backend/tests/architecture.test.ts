import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SRC_ROOT = path.resolve(__dirname, "../src");

function collectTsFiles(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectTsFiles(full));
    } else if (entry.isFile() && entry.name.endsWith(".ts")) {
      files.push(full);
    }
  }
  return files;
}

function extractRelativeImports(filePath: string): string[] {
  const content = fs.readFileSync(filePath, "utf-8");
  const imports: string[] = [];
  const regex = /(?:import|export)\s+(?:[^"']*?\s+from\s+)?["'](\.[^"']+)["']/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(content)) !== null) {
    imports.push(match[1]);
  }
  return imports;
}

function resolveTargetLayer(fromFile: string, relImport: string): string {
  const resolved = path.resolve(path.dirname(fromFile), relImport);
  const relToSrc = path.relative(SRC_ROOT, resolved).replace(/\\/g, "/");
  return relToSrc.split("/")[0] ?? "";
}

describe("One-way layer dependency architecture", () => {
  it("domain layer has zero dependencies on db, repositories, services, or api", () => {
    const files = collectTsFiles(path.join(SRC_ROOT, "domain"));
    for (const file of files) {
      for (const imp of extractRelativeImports(file)) {
        const target = resolveTargetLayer(file, imp);
        expect(["db", "repositories", "services", "api"]).not.toContain(target);
      }
    }
  });

  it("repositories layer only depends on db and domain (never services or api)", () => {
    const files = collectTsFiles(path.join(SRC_ROOT, "repositories"));
    for (const file of files) {
      for (const imp of extractRelativeImports(file)) {
        const target = resolveTargetLayer(file, imp);
        expect(["services", "api"]).not.toContain(target);
      }
    }
  });

  it("services layer only depends on repositories and domain (never db or api)", () => {
    const files = collectTsFiles(path.join(SRC_ROOT, "services"));
    for (const file of files) {
      for (const imp of extractRelativeImports(file)) {
        const target = resolveTargetLayer(file, imp);
        expect(["db", "api"]).not.toContain(target);
      }
    }
  });

  it("api layer only depends on services and domain (never repositories or db)", () => {
    const files = collectTsFiles(path.join(SRC_ROOT, "api"));
    for (const file of files) {
      for (const imp of extractRelativeImports(file)) {
        const target = resolveTargetLayer(file, imp);
        expect(["repositories", "db"]).not.toContain(target);
      }
    }
  });
});
