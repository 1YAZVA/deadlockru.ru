/**
 * Shared classification for the patch journal, API state and static export.
 * @param {{ isPatch?: boolean, title: string, titleRu?: string | null }} patch
 */
export function isBalancePatch(patch) {
  return patch.isPatch || /исправления (?:от|режима)|\b(?:hotfix|patch notes|gameplay update)\b/i.test(patch.titleRu || "") ||
    /\b(?:hotfix|patch notes|gameplay update|minor update)\b/i.test(patch.title);
}
