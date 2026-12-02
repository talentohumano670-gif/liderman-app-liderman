/** URL of a file in /public that also works when the app is served from a sub-path (GitHub Pages). */
export const asset = (path: string) => `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`;
/** Absolute URL (for print windows opened with about:blank). */
export const absAsset = (path: string) => new URL(asset(path), location.href).href;
