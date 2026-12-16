/** Where the edge impact page took its facts from. */
export const ONBOARDING_REPO = "bfi-finance/bravo-onboarding-service";
export const ONBOARDING_COMMIT = "e18d8de020465f8a83bbb0febc25a1d902855944";
export const ONBOARDING_COMMIT_SHORT = "e18d8de02";
export const ONBOARDING_RELEASE = "4.65.13";
export const JAVA_ROOT = "src/main/java/id/co/bfi/bravo/";

/** GitHub link to a file and line at the pinned onboarding commit. */
export function sourceUrl(file: string, line?: number): string {
  const anchor = line ? `#L${line}` : "";
  return `https://github.com/${ONBOARDING_REPO}/blob/${ONBOARDING_COMMIT}/${JAVA_ROOT}${file}${anchor}`;
}
