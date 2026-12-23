import { vol } from 'memfs';
import path from 'node:path';

import { generateFaviconAssetAsync } from '../favicon';
import type { ExportAssetMap } from '../saveAssets';

jest.mock('../publicFolder', () => ({
  getUserDefinedFile: jest.fn(() => null),
}));

jest.mock('@expo/image-utils', () => ({
  generateImageAsync: jest.fn(async () => ({ source: Buffer.from([0]) })),
  generateFaviconAsync: jest.fn(async () => Buffer.from([1, 2, 3])),
}));

const { getUserDefinedFile } = jest.requireMock('../publicFolder') as {
  getUserDefinedFile: jest.Mock;
};

describe(generateFaviconAssetAsync, () => {
  beforeEach(() => {
    getUserDefinedFile.mockReturnValue(null);
  });

  it('returns `null` when the user already supplied a `public/favicon.ico`', async () => {
    getUserDefinedFile.mockReturnValueOnce('/project/public/favicon.ico');

    const result = await generateFaviconAssetAsync('/project', {
      baseUrl: '',
      outputDir: '/out',
      exp: { name: '', slug: '', web: { favicon: './icon.png' } } as any,
    });

    expect(result).toBeNull();
  });

  it('returns `null` when `web.favicon` is not set', async () => {
    const result = await generateFaviconAssetAsync('/project', {
      baseUrl: '',
      outputDir: '/out',
      exp: { name: '', slug: '' } as any,
    });

    expect(result).toBeNull();
  });

  it('writes the `.ico` into the asset map and returns the `baseUrl`-prefixed href', async () => {
    const files: ExportAssetMap = new Map();
    const result = await generateFaviconAssetAsync('/project', {
      baseUrl: '/app',
      outputDir: '/out',
      files,
      exp: { name: '', slug: '', web: { favicon: './icon.png' } } as any,
    });

    expect(result).toEqual({ href: '/app/favicon.ico' });
    expect(files.get('favicon.ico')).toEqual({
      contents: Buffer.from([1, 2, 3]),
      targetDomain: 'client',
    });
  });

  it('writes to disk when no asset map is provided', async () => {
    const fsMock = jest.spyOn(require('fs').promises, 'writeFile').mockResolvedValue(undefined);
    try {
      await generateFaviconAssetAsync('/project', {
        baseUrl: '',
        outputDir: '/out',
        exp: { name: '', slug: '', web: { favicon: './icon.png' } } as any,
      });
      expect(fsMock).toHaveBeenCalledWith(path.join('/out', 'favicon.ico'), Buffer.from([1, 2, 3]));
    } finally {
      fsMock.mockRestore();
    }
  });

  describe('SVG favicons', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"/>';

    async function generateAsync({
      favicon,
      publicFiles = [],
    }: {
      favicon?: string;
      publicFiles?: string[];
    }) {
      getUserDefinedFile.mockImplementation(
        (_projectRoot: string, [file]: string[]) =>
          publicFiles.find((name) => file === `./${name}`) ?? null
      );
      const files: ExportAssetMap = new Map();
      const result = await generateFaviconAssetAsync('/project', {
        baseUrl: '/app',
        outputDir: '/out',
        files,
        exp: { name: '', slug: '', web: { favicon } } as any,
      });
      return { href: result?.href, files };
    }

    beforeEach(() => {
      vol.fromJSON({ '/project/icon.svg': svg });
    });

    afterEach(() => {
      vol.reset();
      getUserDefinedFile.mockReset();
    });

    it('copies an SVG `web.favicon` without changes', async () => {
      const { href, files } = await generateAsync({ favicon: './icon.svg' });
      expect(href).toBe('/app/favicon.svg');
      expect(files.get('favicon.svg')?.contents.toString()).toBe(svg);
    });

    it('links an SVG `web.favicon` when `public/favicon.ico` exists', async () => {
      const { href, files } = await generateAsync({
        favicon: './icon.svg',
        publicFiles: ['favicon.ico'],
      });
      expect(href).toBe('/app/favicon.svg');
      expect([...files.keys()]).toEqual(['favicon.svg']);
    });

    it('links `public/favicon.svg` and still generates `favicon.ico` from a raster image', async () => {
      const { href, files } = await generateAsync({
        favicon: './icon.png',
        publicFiles: ['favicon.svg'],
      });
      expect(href).toBe('/app/favicon.svg');
      expect([...files.keys()]).toEqual(['favicon.ico']);
    });

    it('does not overwrite files in the public folder', async () => {
      const publicFiles = ['favicon.svg', 'favicon.ico'];
      for (const favicon of ['./icon.svg', './icon.png']) {
        const { href, files } = await generateAsync({ favicon, publicFiles });
        expect(href).toBe('/app/favicon.svg');
        expect(files.size).toBe(0);
      }
    });
  });
});
