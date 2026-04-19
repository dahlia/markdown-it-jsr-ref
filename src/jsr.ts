import { maxWith } from "@std/collections";
import { compare, format, parse, type SemVer } from "@std/semver";

/**
 * A package name including the scope.
 */
export type PackageName = `@${string}/${string}`;

/**
 * A version string.
 */
export type Version =
  | `${number}.${number}.${number}`
  | `${number}.${number}.${number}-${string}`;

/**
 * Split a full package name into its scope and name.
 * @param fullName The full package name.
 * @returns The scope and name.
 */
export function splitPackageName(fullName: PackageName): [string, string] {
  const match = fullName.match(/^@([^/]+)\/(.+)$/);
  return [match![1], match![2]];
}

/**
 * A symbol in a package.
 */
export interface Symbol {
  id: string;
  kind: SymbolKind[];
  name: string;
  file: string;
  doc: string;
  url: string;
  deprecated: boolean;
}

/**
 * A kind of a {@link Symbol}.
 */
export interface SymbolKind {
  kind: string;
  char: string;
  title: string;
}

const symbolKindOrder: Record<string, number> = {
  Class: 0,
  Interface: 1,
  TypeAlias: 2,
  Variable: 3,
  Function: 4,
  Method: 5,
  Property: 6,
};

function compareSymbolKinds(a: SymbolKind, b: SymbolKind): number {
  const aOrder = symbolKindOrder[a.kind] ?? Number.MAX_SAFE_INTEGER;
  const bOrder = symbolKindOrder[b.kind] ?? Number.MAX_SAFE_INTEGER;
  if (aOrder !== bOrder) return aOrder - bOrder;
  if (a.kind !== b.kind) return a.kind.localeCompare(b.kind);
  if (a.char !== b.char) return a.char.localeCompare(b.char);
  return a.title.localeCompare(b.title);
}

function normalizeSymbolKinds(value: unknown): SymbolKind[] {
  if (!Array.isArray(value)) return [];
  const kinds = value
    .filter((kind): kind is Record<string, unknown> => {
      return kind != null && typeof kind === "object";
    })
    .map((kind) => ({
      kind: typeof kind.kind === "string" ? kind.kind : "",
      char: typeof kind.char === "string" ? kind.char : "",
      title: typeof kind.title === "string" ? kind.title : "",
    }))
    .filter((kind) =>
      kind.kind.length > 0 && kind.char.length > 0 && kind.title.length > 0
    )
    .sort(compareSymbolKinds);
  return kinds.filter((kind, index) =>
    index === 0 ||
    compareSymbolKinds(kinds[index - 1], kind) !== 0
  );
}

function normalizeSymbol(value: unknown): Symbol | null {
  if (value == null || typeof value !== "object") return null;
  const node = value as Record<string, unknown>;
  if (
    typeof node.id !== "string" || typeof node.name !== "string" ||
    typeof node.file !== "string" || typeof node.url !== "string"
  ) {
    return null;
  }
  const kind = normalizeSymbolKinds(node.kind);
  if (kind.length < 1) return null;
  return {
    id: node.id,
    kind,
    name: node.name,
    file: node.file,
    doc: typeof node.doc === "string" ? node.doc : "",
    url: node.url,
    deprecated: node.deprecated === true,
  };
}

function compareSymbolPriority(
  a: Pick<Symbol, "file" | "url">,
  b: Pick<Symbol, "file" | "url">,
): number {
  const aRootFile = a.file === "." ? 0 : 1;
  const bRootFile = b.file === "." ? 0 : 1;
  if (aRootFile !== bRootFile) return aRootFile - bRootFile;
  const aRootUrl = a.url.includes("/doc/~/") ? 0 : 1;
  const bRootUrl = b.url.includes("/doc/~/") ? 0 : 1;
  if (aRootUrl !== bRootUrl) return aRootUrl - bRootUrl;
  if (a.file.length !== b.file.length) return a.file.length - b.file.length;
  if (a.url.length !== b.url.length) return a.url.length - b.url.length;
  return a.url.localeCompare(b.url);
}

function upsertIndex(
  index: Index,
  key: string,
  symbol: Symbol,
  label: string,
  url: string,
) {
  const entry = { ...symbol, label, url };
  const existing = index[key];
  if (existing == null || compareSymbolPriority(entry, existing) < 0) {
    index[key] = entry;
  }
}

/**
 * Get the symbols in a package.
 * @param packageName A package name including the scope.
 * @param version A version string.
 * @returns The symbols.
 */
export async function fetchSymbols(
  packageName: PackageName,
  version: Version,
): Promise<Symbol[]> {
  const [scope, name] = splitPackageName(packageName);
  const response = await fetch(
    `https://jsr.io/api/scopes/${scope}/packages/${name}/versions/${
      encodeURIComponent(version)
    }/docs/search`,
  );
  // deno-lint-ignore no-explicit-any
  const json = await response.json() as any;
  if (!Array.isArray(json.nodes)) return [];
  return json.nodes
    .map(normalizeSymbol)
    .filter((symbol: Symbol | null): symbol is Symbol => symbol != null);
}

/**
 * An entry in the index.
 */
export type IndexEntry = Symbol & { label: string };

/**
 * An index of a package.
 */
export type Index = Record<string, IndexEntry>;

/**
 * Get the index of a package.
 * @param packageName A package name including the scope.
 * @param version A version string.
 * @param progress A callback to report the progress.
 * @returns The index of a package.
 */
export async function fetchIndex(
  packageName: PackageName,
  version: Version,
): Promise<Index> {
  const symbols = await fetchSymbols(
    packageName,
    version,
  );
  const index: Index = {};
  for (const symbol of symbols) {
    const kinds = symbol.kind.map((kind) => kind.kind);
    let label: string;
    if (
      kinds.includes("Class") || kinds.includes("Interface") ||
      kinds.includes("TypeAlias") || kinds.includes("Variable")
    ) {
      label = symbol.name;
    } else if (kinds.includes("Function")) {
      label = `${symbol.name}()`;
    } else if (kinds.includes("Method")) {
      label = symbol.name.replace(/\.prototype\./, ".") + "()";
    } else if (kinds.includes("Property")) {
      label = symbol.name.replace(/\.prototype\./, ".");
    } else {
      label = symbol.name;
    }
    const url = "https://jsr.io/" + symbol.url.replace(/^\/+/, "");
    upsertIndex(index, label, symbol, label, url);
    if (kinds.includes("Class")) {
      upsertIndex(
        index,
        `new ${label}`,
        symbol,
        `new ${label}`,
        `${url}#constructors`,
      );
      upsertIndex(
        index,
        `new ${label}()`,
        symbol,
        `new ${label}`,
        `${url}#constructors`,
      );
    }
    if (kinds.includes("Method") || kinds.includes("Property")) {
      upsertIndex(
        index,
        `~${label}`,
        symbol,
        label.replace(/^[^.]+\./, ""),
        url,
      );
    }
    if (kinds.includes("Method")) {
      // JSR has a bug that properties are recognized as methods.
      const propertyLikeLabel = label.replace(/\(\)$/, "");
      upsertIndex(index, propertyLikeLabel, symbol, propertyLikeLabel, url);
      upsertIndex(
        index,
        `~${propertyLikeLabel}`,
        symbol,
        propertyLikeLabel.replace(/^[^.]+\./, ""),
        url,
      );
    }
  }
  return index;
}

/**
 * Fetch the latest version of a package.
 * @param packageName A package name including the scope.
 * @param unstable Whether to include unstable versions.
 * @returns The latest version of the package.  If no version is found,
 *          `null` is returned.
 */
export async function fetchLatestVersion(
  packageName: PackageName,
  unstable = false,
): Promise<Version | null> {
  const response = await fetch(`https://jsr.io/${packageName}/meta.json`);
  // deno-lint-ignore no-explicit-any
  const json = await response.json() as any;
  let versions: SemVer[] = Object.entries(json.versions)
    // deno-lint-ignore no-explicit-any
    .filter(([_, meta]: [string, any]) => meta.yanked !== true)
    .map(([version]) => parse(version));
  if (!unstable) {
    versions = versions.filter((version) =>
      version.prerelease == null || version.prerelease.length == 0
    );
  }
  const latest = maxWith(versions, compare);
  if (latest) return format(latest) as Version;
  return null;
}
