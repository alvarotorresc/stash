/** The extension signed by Mozilla, served from `public/extension`. Rename it on every version. */
export const FIREFOX_EXTENSION_URL = '/extension/stash-firefox-1.0.0.xpi';

/** `strict_min_version` of the extension. */
const MIN_FIREFOX = 140;

/** True on desktop Firefox recent enough for the extension; it is not made for Android. */
export function canInstallFirefoxExtension(userAgent: string = navigator.userAgent): boolean {
  if (/Android|Mobile|Tablet/i.test(userAgent)) return false;
  const version = /\bFirefox\/(\d+)/.exec(userAgent)?.[1];
  return version !== undefined && Number(version) >= MIN_FIREFOX;
}
