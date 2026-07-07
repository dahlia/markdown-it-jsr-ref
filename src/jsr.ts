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

interface JsrError {
  code?: string;
  message?: string;
}

interface FetchSymbolsResult {
  symbols: Symbol[];
  version: Version;
}

/**
 * Fetch the docs-latest version of a package.
 * @param packageName A package name including the scope.
 * @returns The latest version JSR serves documentation for.
 */
export async function fetchDocsLatestVersion(
  packageName: PackageName,
): Promise<Version | null> {
  const response = await fetch(`https://jsr.io/${packageName}/meta.json`);
  // deno-lint-ignore no-explicit-any
  const json = await response.json() as any;
  return typeof json.latest === "string" ? json.latest as Version : null;
}

async function fetchSymbolsForVersion(
  packageName: PackageName,
  version: Version,
): Promise<{ response: Response; json: unknown }> {
  const [scope, name] = splitPackageName(packageName);
  const response = await fetch(
    `https://jsr.io/api/scopes/${scope}/packages/${name}/versions/${
      encodeURIComponent(version)
    }/docs/search`,
  );
  const json = await response.json();
  return { response, json };
}

function formatJsrError(json: unknown): string {
  const error = json as JsrError;
  if (typeof error.code !== "string" && typeof error.message !== "string") {
    return "";
  }
  const details = [error.code, error.message].filter((value) =>
    typeof value === "string" && value.length > 0
  );
  return ` (${details.join(": ")})`;
}

function getSymbolsFromResponse(
  json: unknown,
  packageName: PackageName,
  version: Version,
): Symbol[] {
  // deno-lint-ignore no-explicit-any
  const nodes = (json as any).nodes;
  if (!Array.isArray(nodes)) {
    throw new Error(
      `Unexpected JSR docs search response for ${packageName}@${version}: ` +
        "missing nodes.",
    );
  }
  return nodes
    .map(normalizeSymbol)
    .filter((symbol: Symbol | null): symbol is Symbol => symbol != null);
}

async function fetchSymbolsWithVersion(
  packageName: PackageName,
  version: Version,
): Promise<FetchSymbolsResult> {
  const { response, json } = await fetchSymbolsForVersion(packageName, version);
  if (response.ok) {
    return {
      symbols: getSymbolsFromResponse(json, packageName, version),
      version,
    };
  }
  const error = json as JsrError;
  if (error.code === "docsOnlyForLatestVersion") {
    const docsVersion = await fetchDocsLatestVersion(packageName);
    if (docsVersion != null && docsVersion !== version) {
      const retry = await fetchSymbolsForVersion(packageName, docsVersion);
      if (retry.response.ok) {
        return {
          symbols: getSymbolsFromResponse(retry.json, packageName, docsVersion),
          version: docsVersion,
        };
      }
      throw new Error(
        `JSR docs search failed for ${packageName}@${docsVersion}: ` +
          `${retry.response.status} ${retry.response.statusText}` +
          formatJsrError(retry.json),
      );
    }
    throw new Error(
      `JSR documentation for ${packageName}@${version} is only available ` +
        "for the latest docs version, but that version could not be resolved.",
    );
  }
  throw new Error(
    `JSR docs search failed for ${packageName}@${version}: ` +
      `${response.status} ${response.statusText}` + formatJsrError(json),
  );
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
  return (await fetchSymbolsWithVersion(packageName, version)).symbols;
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
 * An index and the version JSR served documentation for.
 */
export interface FetchIndexResult {
  index: Index;
  version: Version;
}

function buildIndex(symbols: Symbol[]): Index {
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
    if (kinds.includes("Function")) {
      const labelWithoutCall = label.replace(/\(\)$/, "");
      upsertIndex(index, labelWithoutCall, symbol, label, url);
    }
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
      const labelWithoutCall = label.replace(/\(\)$/, "");
      upsertIndex(index, labelWithoutCall, symbol, labelWithoutCall, url);
      upsertIndex(
        index,
        `~${labelWithoutCall}`,
        symbol,
        labelWithoutCall.replace(/^[^.]+\./, ""),
        url,
      );
    }
  }
  return index;
}

/**
 * Get the index of a package and the version JSR served documentation for.
 * @param packageName A package name including the scope.
 * @param version A version string.
 * @returns The index of a package and the resolved docs version.
 */
export async function fetchIndexWithVersion(
  packageName: PackageName,
  version: Version,
): Promise<FetchIndexResult> {
  const { symbols, version: docsVersion } = await fetchSymbolsWithVersion(
    packageName,
    version,
  );
  return { index: buildIndex(symbols), version: docsVersion };
}

/**
 * Get the index of a package.
 * @param packageName A package name including the scope.
 * @param version A version string.
 * @returns The index of a package.
 */
export async function fetchIndex(
  packageName: PackageName,
  version: Version,
): Promise<Index> {
  return (await fetchIndexWithVersion(packageName, version)).index;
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
