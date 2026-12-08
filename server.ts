import dotenv from 'dotenv';
import express from 'express';

dotenv.config({ path: '.env.development.local', override: false });

const PORT = Number(process.env.PORT || 3000);

async function startServer(): Promise<void> {
  const { app } = await import('./server/app');

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = new URL('./dist', import.meta.url).pathname;
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(`${distDir}/index.html`);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Ryst server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((error) => {
  console.error('Failed to start Ryst server:', error);
  process.exit(1);
});
