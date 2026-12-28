import { describe, expect, it } from 'vitest';
import { canInstallFirefoxExtension } from './extension';

const firefox = (platform: string, version: number) =>
  `Mozilla/5.0 (${platform}; rv:${version}.0) Gecko/20100101 Firefox/${version}.0`;

describe('canInstallFirefoxExtension', () => {
  it('should accept desktop Firefox from the minimum version', () => {
    expect(canInstallFirefoxExtension(firefox('X11; Linux x86_64', 140))).toBe(true);
    expect(canInstallFirefoxExtension(firefox('Windows NT 10.0; Win64; x64', 158))).toBe(true);
  });

  it('should reject an older Firefox', () => {
    expect(canInstallFirefoxExtension(firefox('X11; Linux x86_64', 139))).toBe(false);
  });

  it('should reject Firefox for Android', () => {
    expect(canInstallFirefoxExtension(firefox('Android 16; Mobile', 158))).toBe(false);
  });

  it('should reject other browsers', () => {
    expect(
      canInstallFirefoxExtension(
        'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
      ),
    ).toBe(false);
  });
});
