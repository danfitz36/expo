import type { ExpoConfig } from '@expo/config';
import { getConfig } from '@expo/config';
import { generateFaviconAsync, generateImageAsync } from '@expo/image-utils';
import fs from 'node:fs';
import path from 'node:path';

import { Log } from '../log';
import { debugEvent } from './events';
import { getUserDefinedFile } from './publicFolder';
import type { ExportAssetMap } from './saveAssets';

/** @returns the file system path for a user-defined favicon.ico file in the public folder. */
export function getUserDefinedFaviconFile(projectRoot: string): string | null {
  return getUserDefinedFile(projectRoot, ['./favicon.ico']);
}

function isSvgFile(filePath: string): boolean {
  return path.extname(filePath).toLowerCase() === '.svg';
}

/**
 * Browsers discover `/favicon.ico` without a `<link>`, but not `/favicon.svg`.
 *
 * @returns the href to link when the project has an SVG favicon, or `null`.
 */
export function getSvgFaviconHref(projectRoot: string, exp: ExpoConfig): string | null {
  const hasSvgFavicon =
    isSvgFile(exp.web?.favicon ?? '') || !!getUserDefinedFile(projectRoot, ['./favicon.svg']);
  return hasSvgFavicon ? '/favicon.svg' : null;
}

/**
 * Generate a favicon.ico from `web.favicon` in the Expo config and write it into the asset map
 * (or to disk if no asset map is provided). An SVG is copied to favicon.svg without changes.
 *
 * Files in the public folder are never overwritten. When the project has an SVG favicon, only the
 * SVG is linked, because Chrome prefers a linked favicon.ico over an SVG.
 *
 * @returns the public href for the favicon to link, or `null` when a user-supplied
 *   `favicon.ico` already exists in the public folder (browsers resolve it at `/favicon.ico`
 *   automatically) or when no `web.favicon` is configured.
 */
export async function generateFaviconAssetAsync(
  projectRoot: string,
  {
    baseUrl,
    outputDir,
    files,
    exp = getConfig(projectRoot).exp,
  }: { outputDir: string; baseUrl: string; files?: ExportAssetMap; exp?: ExpoConfig }
): Promise<{ href: string } | null> {
  const hasPublicIco = !!getUserDefinedFaviconFile(projectRoot);
  const hasPublicSvg = !!getUserDefinedFile(projectRoot, ['./favicon.svg']);
  if (hasPublicIco && !hasPublicSvg && !isSvgFile(exp.web?.favicon ?? '')) {
    return null;
  }

  const data = await getFaviconFromExpoConfigAsync(projectRoot, {
    exp,
  });

  if (data && !getUserDefinedFile(projectRoot, [`./${data.path}`])) {
    const assetPath = path.join(outputDir, data.path);
    if (files) {
      debugEvent('favicon:storing_asset', { assetPath });
      files.set(data.path, {
        contents: data.source,
        targetDomain: 'client',
      });
    } else {
      debugEvent('favicon:writing_asset', { assetPath });
      await fs.promises.writeFile(assetPath, data.source);
    }
  }

  const linkedPath = hasPublicSvg ? 'favicon.svg' : data?.path;
  return linkedPath ? { href: `${baseUrl}/${linkedPath}` } : null;
}

export async function getFaviconFromExpoConfigAsync(
  projectRoot: string,
  { force = false, exp = getConfig(projectRoot).exp }: { force?: boolean; exp?: ExpoConfig } = {}
) {
  const src = exp.web?.favicon ?? null;
  if (!src) {
    return null;
  }

  const dims = [16, 32, 48];
  const cacheType = 'favicon';

  const size = dims[dims.length - 1]!;
  try {
    if (isSvgFile(src)) {
      const source = await fs.promises.readFile(path.resolve(projectRoot, src));
      return { source, path: 'favicon.svg' };
    }

    const { source } = await generateImageAsync(
      { projectRoot, cacheType },
      {
        resizeMode: 'contain',
        src,
        backgroundColor: 'transparent',
        width: size,
        height: size,
        name: `favicon-${size}.png`,
      }
    );

    const faviconBuffer = await generateFaviconAsync(source, dims);

    return { source: faviconBuffer, path: 'favicon.ico' };
  } catch (error: any) {
    // Check for ENOENT
    if (!force && error.code === 'ENOENT') {
      Log.warn(`Favicon source file in Expo config (web.favicon) does not exist: ${src}`);
      return null;
    }
    throw error;
  }
}
