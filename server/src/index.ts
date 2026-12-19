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
        milestone: 1,
        defaultDesktopColor: DEFAULT_WALLPAPER_CONFIG.backgroundColor,
      }),
    );
    return;
  }

  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Winboos 98 Server - pronto para WebSockets/Yjs no Marco 2.\n');
});

server.listen(PORT, () => {
  console.log(`[winboos-server] listening on http://localhost:${PORT}`);
});
