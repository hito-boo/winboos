import http from 'node:http';
import { DEFAULT_WALLPAPER_CONFIG } from '@winboos/shared';

const PORT = Number(process.env.PORT ?? 3001);

const server = http.createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        status: 'ok',
        service: 'winboos-server',
        version: '0.1.0',
        defaultDesktopColor: DEFAULT_WALLPAPER_CONFIG.backgroundColor,
      }),
    );
    return;
  }

  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Winboos 98 Server - pronto para WebSockets/Yjs na v0.2.0.\n');
});

server.listen(PORT, () => {
  console.log(`[winboos-server] listening on http://localhost:${PORT}`);
});
