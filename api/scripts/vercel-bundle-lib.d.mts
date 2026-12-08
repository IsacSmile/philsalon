export function extractBundleExternalSpecifiers(
  code: string,
  metafile?: { outputs?: Record<string, { imports?: Array<{ path?: string }> }> } | null,
): string[];

export function findDisallowedBundleImports(specifiers: readonly string[]): string[];

