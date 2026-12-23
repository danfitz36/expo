import { vol } from 'memfs';

import { FaviconMiddleware } from '../FaviconMiddleware';
import type { ServerRequest, ServerResponse } from '../server.types';

const asRequest = (req: Partial<ServerRequest>) => req as ServerRequest;

beforeEach(() => vol.reset());

function getMockRes() {
  return {
    end: jest.fn(),
    setHeader: jest.fn(),
  } as unknown as ServerResponse;
}

it(`skips when favicon request is invalid`, async () => {
  vol.fromJSON(
    {
      '/package.json': JSON.stringify({}),
      '/app.json': JSON.stringify({ sdkVersion: '49.0.0' }),
      '/public/favicon.ico': '...',
    },
    '/'
  );

  const middleware = new FaviconMiddleware('/').getHandler();

  const res = getMockRes();
  const next = jest.fn();
  await middleware(
    asRequest({
      url: '/favicon.ico',
      // THIS IS THE DIFFERENCE
      method: 'POST',
    }),
    res,
    next
  );

  expect(next).toHaveBeenCalledTimes(1);
  expect(next).toHaveBeenCalledWith();
  expect(res.end).toHaveBeenCalledTimes(0);
});

it(`skips when user-defined favicon is used`, async () => {
  vol.fromJSON(
    {
      '/package.json': JSON.stringify({}),
      '/app.json': JSON.stringify({ sdkVersion: '49.0.0' }),
      '/public/favicon.ico': '...',
    },
    '/'
  );

  const middleware = new FaviconMiddleware('/').getHandler();

  const res = getMockRes();
  const next = jest.fn();
  await middleware(
    asRequest({
      url: '/favicon.ico',
      method: 'GET',
    }),
    res,
    next
  );

  // Falls back on the serve static middleware.
  expect(next).toHaveBeenCalledTimes(1);
  expect(next).toHaveBeenCalledWith();
  expect(res.end).toHaveBeenCalledTimes(0);
});

it(`generates a favicon from Expo config`, async () => {
  vol.fromJSON(
    {
      'assets/favicon.png': '...',
      'package.json': JSON.stringify({}),
      'app.json': JSON.stringify({
        sdkVersion: '49.0.0',
        web: { favicon: './assets/favicon.png' },
      }),
    },
    '/'
  );

  const middleware = new FaviconMiddleware('/').getHandler();

  const res = getMockRes();
  const next = jest.fn();
  await middleware(
    asRequest({
      url: '/favicon.ico',
      method: 'GET',
    }),
    res,
    next
  );

  // Falls back on the serve static middleware.
  expect(next).toHaveBeenCalledTimes(0);
  expect(res.end).toHaveBeenCalledTimes(1);
  expect(res.end).toHaveBeenCalledWith(Buffer.from('...'));
});

describe('SVG `web.favicon`', () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg"/>';

  beforeEach(() => {
    vol.fromJSON(
      {
        'assets/favicon.svg': svg,
        'package.json': JSON.stringify({}),
        'app.json': JSON.stringify({
          sdkVersion: '49.0.0',
          web: { favicon: './assets/favicon.svg' },
        }),
      },
      '/'
    );
  });

  it.each(['/favicon.svg', '/favicon.svg?v=2'])('serves the unmodified SVG at %s', async (url) => {
    const res = getMockRes();
    const next = jest.fn();
    await new FaviconMiddleware('/').getHandler()(asRequest({ url, method: 'GET' }), res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.setHeader).toHaveBeenCalledWith('Content-Type', 'image/svg+xml');
    expect(jest.mocked(res.end).mock.calls[0]![0].toString()).toBe(svg);
  });

  it('does not serve the SVG at /favicon.ico', async () => {
    const res = getMockRes();
    const next = jest.fn();
    await new FaviconMiddleware('/').getHandler()(
      asRequest({ url: '/favicon.ico', method: 'GET' }),
      res,
      next
    );

    expect(next).toHaveBeenCalledWith();
    expect(res.end).not.toHaveBeenCalled();
  });
});

it(`fails when favicon from Expo config is invalid`, async () => {
  vol.fromJSON(
    {
      // Missing file
      //   'assets/favicon.png': '...',
      'package.json': JSON.stringify({}),
      'app.json': JSON.stringify({
        sdkVersion: '49.0.0',
        web: { favicon: './assets/favicon.png' },
      }),
    },
    '/'
  );

  const middleware = new FaviconMiddleware('/').getHandler();

  const res = getMockRes();
  const next = jest.fn();
  await middleware(
    asRequest({
      url: '/favicon.ico',
      method: 'GET',
    }),
    res,
    next
  );

  expect(next).toHaveBeenCalledTimes(1);
  expect(next).toHaveBeenCalledWith();
});
