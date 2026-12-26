// The mirrors that serve files from the repository's static branch. The same host order is used
// by listing covers, the shelf JSON, and the official sub-app's assets, so one failure rotates
// through the same list everywhere.
export const REPO = "wanderingmeow/furmony-gallery";
export const STATIC_BRANCH = "static";

export const MIRROR_HOSTS = [
  "testingcf.jsdelivr.net",
  "gcore.jsdelivr.net",
  "fastly.jsdelivr.net",
  "raw.githubusercontent.com",
] as const;

export const mirrorBase = (host: string): string =>
  host === "raw.githubusercontent.com"
    ? `https://${host}/${REPO}/${STATIC_BRANCH}/`
    : `https://${host}/gh/${REPO}@${STATIC_BRANCH}/`;

export const mirrorFile = (host: string, path: string): string =>
  `${mirrorBase(host)}${path}`;

/** Every mirror for a file on the static branch, in fallback order. */
export function staticCandidates(path: string): readonly string[] {
  return MIRROR_HOSTS.map((host) => mirrorFile(host, path));
}

/** The first mirror for a file on the static branch. */
export function staticUrl(path: string): string {
  return mirrorFile(MIRROR_HOSTS[0], path);
}

/** The static-branch path carried by a mirror URL, or undefined for any other address. */
export function staticPathForUrl(url: string): string | undefined {
  for (const host of MIRROR_HOSTS) {
    const base = mirrorBase(host);
    if (url.startsWith(base)) return url.slice(base.length);
  }
  return undefined;
}
