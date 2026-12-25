import { Hono } from 'hono';
import type { FetchImpl } from './crm/ghl.ts';
import type { AppContextEnv } from './env.ts';
import { bodySizeLimit, logEvent, securityHeadersAndCors } from './middleware/security.ts';
import { createAdminRoutes } from './routes/admin.ts';
import { createAdminAuthRoutes } from './routes/adminAuth.ts';
import { createPublicRoutes } from './routes/public.ts';

export function createApp(options?: { crmFetch?: FetchImpl }) {
  const app = new Hono<AppContextEnv>();

  app.use('*', securityHeadersAndCors);
  app.use('*', bodySizeLimit);

  app.route('/api', createPublicRoutes({ crmFetch: options?.crmFetch }));
  app.route('/api/admin/auth', createAdminAuthRoutes());
  app.route('/api/admin', createAdminRoutes({ crmFetch: options?.crmFetch }));

  app.notFound((c) => c.json({ error: 'API route not found.' }, 404));

  app.onError((err, c) => {
    logEvent('error', 'unhandled_worker_error', {
      requestId: c.get('requestId'),
      path: new URL(c.req.url).pathname,
      method: c.req.method,
      errorName: err.name,
    });
    return c.json({ error: 'An unexpected server error occurred. Please try again.' }, 500);
  });

  return app;
}

const app = createApp();
export default app;
