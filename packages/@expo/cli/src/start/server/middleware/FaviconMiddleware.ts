import { getFaviconFromExpoConfigAsync } from '../../../export/favicon';
import { ExpoMiddleware } from './ExpoMiddleware';
import { event } from './events';
import type { ServerNext, ServerRequest, ServerResponse } from './server.types';

/**
 * Middleware for serving `web.favicon` as `/favicon.svg` when it is an SVG, or as a generated
 * `/favicon.ico` otherwise.
 *
 * Test by making a get request with:
 * curl -v http://localhost:8081/favicon.ico
 */
export class FaviconMiddleware extends ExpoMiddleware {
  constructor(protected projectRoot: string) {
    super(projectRoot, ['/favicon.ico', '/favicon.svg']);
  }

  async handleRequestAsync(
    req: ServerRequest,
    res: ServerResponse,
    next: ServerNext
  ): Promise<void> {
    if (!['GET', 'HEAD'].includes(req.method || '')) {
      return next();
    }

    let favicon: Awaited<ReturnType<typeof getFaviconFromExpoConfigAsync>>;
    try {
      favicon = await getFaviconFromExpoConfigAsync(this.projectRoot, { force: true });
    } catch (error: any) {
      // Pass through on ENOENT errors
      event('favicon:generate_failed', { error: event.error(error as Error) });
      if (error.code === 'ENOENT') {
        return next();
      }
      return next(error);
    }
    if (!favicon || URL.parse(req.url!, 'file:')?.pathname !== `/${favicon.path}`) {
      return next();
    }
    res.setHeader(
      'Content-Type',
      favicon.path === 'favicon.svg' ? 'image/svg+xml' : 'image/x-icon'
    );
    res.end(favicon.source);
  }
}
