import http from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocketServer, WebSocket, type RawData } from 'ws';
import * as Y from 'yjs';
import * as syncProtocol from 'y-protocols/sync';
import * as awarenessProtocol from 'y-protocols/awareness';
import * as encoding from 'lib0/encoding';
import * as decoding from 'lib0/decoding';
import { sanitizeRoomCode } from '@winboos/shared';

const PORT = Number(process.env.PORT ?? 3001);
const TRUST_PROXY = process.env.TRUST_PROXY === 'true';

const HEARTBEAT_INTERVAL_MS = 30_000;
const ROOM_CLEANUP_GRACE_MS = 5 * 60_000;

const MAX_WS_PAYLOAD_BYTES = Number(process.env.MAX_WS_PAYLOAD_BYTES ?? 2 * 1024 * 1024); // 2 MiB
const MAX_ROOM_DOC_BYTES = Number(process.env.MAX_ROOM_DOC_BYTES ?? 4 * 1024 * 1024); // 4 MiB
const MAX_AWARENESS_PAYLOAD_BYTES = Number(process.env.MAX_AWARENESS_PAYLOAD_BYTES ?? 200 * 1024); // 200 KB
const MAX_ROOMS = Number(process.env.MAX_ROOMS ?? 200);
const MAX_CONNS_PER_ROOM = Number(process.env.MAX_CONNS_PER_ROOM ?? 40);
const MAX_CONNS_PER_IP = Number(process.env.MAX_CONNS_PER_IP ?? 15);
const MAX_TOTAL_CONNS = Number(process.env.MAX_TOTAL_CONNS ?? 500);

const RATE_WINDOW_MS = 1000;
const MAX_MSGS_PER_SEC = Number(process.env.MAX_MSGS_PER_SEC ?? 120);
const MAX_BYTES_PER_SEC = Number(process.env.MAX_BYTES_PER_SEC ?? 2 * 1024 * 1024);
const MAX_RATE_VIOLATIONS = 3;

const ALLOWED_ORIGINS: ReadonlySet<string> = new Set(
  (process.env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean),
);

const MESSAGE_SYNC = 0;
const MESSAGE_AWARENESS = 1;
const MESSAGE_QUERY_AWARENESS = 3;

interface ConnectionMeta {
  ip: string;
  controlledIds: Set<number>;
  isAlive: boolean;
  rateWindowStart: number;
  msgsInWindow: number;
  bytesInWindow: number;
  rateViolations: number;
}

interface RoomSession {
  roomCode: string;
  doc: Y.Doc;
  awareness: awarenessProtocol.Awareness;
  conns: Map<WebSocket, ConnectionMeta>;
  cleanupTimer: NodeJS.Timeout | null;
  updatesSinceSizeCheck: number;
  approxDocBytes: number;
}

const rooms = new Map<string, RoomSession>();
const ipConnectionCounts = new Map<string, number>();

function isPrivateOrLocalHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1') {
    return true;
  }
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)) return true;
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(host)) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/.test(host)) return true;
  return false;
}

function isAllowedOrigin(originHeader: string | undefined, hostHeader: string | undefined): boolean {
  if (ALLOWED_ORIGINS.size > 0) {
    if (!originHeader) return false;
    return ALLOWED_ORIGINS.has(originHeader.trim().toLowerCase());
  }

  // Dev fallback when ALLOWED_ORIGINS is not explicitly configured
  if (!originHeader) return true;

  try {
    const parsedOrigin = new URL(originHeader);
    if (parsedOrigin.protocol !== 'http:' && parsedOrigin.protocol !== 'https:') {
      return false;
    }
    if (isPrivateOrLocalHost(parsedOrigin.hostname)) {
      return true;
    }
    if (hostHeader) {
      const serverHostname = hostHeader.split(':')[0]?.toLowerCase();
      if (serverHostname && parsedOrigin.hostname.toLowerCase() === serverHostname) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

function getClientIp(req: http.IncomingMessage): string {
  if (TRUST_PROXY) {
    const forwarded = req.headers['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.trim().length > 0) {
      return forwarded.split(',')[0].trim();
    }
  }
  return req.socket.remoteAddress || 'unknown';
}

function rejectUpgrade(socket: Duplex, statusCode: number, reason: string): void {
  const body = `${reason}\n`;
  socket.write(
    `HTTP/1.1 ${statusCode} ${reason}\r\n` +
      'Content-Type: text/plain; charset=utf-8\r\n' +
      `Content-Length: ${Buffer.byteLength(body)}\r\n` +
      'Connection: close\r\n\r\n' +
      body,
  );
  socket.destroy();
}

function sendBinary(conn: WebSocket, payload: Uint8Array): void {
  if (conn.readyState !== WebSocket.OPEN) {
    return;
  }
  try {
    conn.send(payload, (err) => {
      if (err) {
        conn.close();
      }
    });
  } catch {
    conn.close();
  }
}

function rawDataToUint8Array(data: RawData): Uint8Array {
  if (data instanceof Uint8Array) {
    return data;
  }
  if (Array.isArray(data)) {
    return new Uint8Array(Buffer.concat(data));
  }
  if (data instanceof ArrayBuffer) {
    return new Uint8Array(data);
  }
  return new Uint8Array(data);
}

function parseRoomCodeFromUrl(rawUrl: string | undefined): string {
  try {
    const parsed = new URL(rawUrl ?? '/', 'http://localhost');
    const firstSegment = decodeURIComponent(parsed.pathname.replace(/^\/+/, '').split('/')[0] ?? '');
    return sanitizeRoomCode(firstSegment) || 'lobby';
  } catch {
    return 'lobby';
  }
}

function getTotalConnections(): number {
  let total = 0;
  for (const room of rooms.values()) {
    total += room.conns.size;
  }
  return total;
}

function getOrCreateRoom(roomCode: string): RoomSession {
  const existing = rooms.get(roomCode);
  if (existing) {
    if (existing.cleanupTimer) {
      clearTimeout(existing.cleanupTimer);
      existing.cleanupTimer = null;
    }
    return existing;
  }

  const doc = new Y.Doc();
  const awareness = new awarenessProtocol.Awareness(doc);
  awareness.setLocalState(null);

  const room: RoomSession = {
    roomCode,
    doc,
    awareness,
    conns: new Map(),
    cleanupTimer: null,
    updatesSinceSizeCheck: 0,
    approxDocBytes: 0,
  };

  doc.on('update', (update: Uint8Array, origin: unknown) => {
    room.updatesSinceSizeCheck += 1;
    room.approxDocBytes += update.byteLength;
    if (room.updatesSinceSizeCheck >= 40) {
      room.updatesSinceSizeCheck = 0;
      room.approxDocBytes = Y.encodeStateAsUpdate(doc).byteLength;
    }

    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, MESSAGE_SYNC);
    syncProtocol.writeUpdate(encoder, update);
    const message = encoding.toUint8Array(encoder);

    for (const conn of room.conns.keys()) {
      if (conn !== origin) {
        sendBinary(conn, message);
      }
    }
  });

  awareness.on(
    'update',
    (
      { added, updated, removed }: { added: number[]; updated: number[]; removed: number[] },
      origin: unknown,
    ) => {
      const changedClients = [...added, ...updated, ...removed];
      if (changedClients.length === 0) return;

      if (origin instanceof WebSocket) {
        const meta = room.conns.get(origin);
        if (meta) {
          for (const id of added) meta.controlledIds.add(id);
          for (const id of updated) meta.controlledIds.add(id);
          for (const id of removed) meta.controlledIds.delete(id);
        }
      }

      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, MESSAGE_AWARENESS);
      encoding.writeVarUint8Array(
        encoder,
        awarenessProtocol.encodeAwarenessUpdate(awareness, changedClients),
      );
      const message = encoding.toUint8Array(encoder);

      for (const conn of room.conns.keys()) {
        if (conn !== origin) {
          sendBinary(conn, message);
        }
      }
    },
  );

  rooms.set(roomCode, room);
  console.log(`[winboos-server] room created: #${roomCode}`);
  return room;
}

function scheduleRoomCleanup(room: RoomSession): void {
  if (room.cleanupTimer || room.conns.size > 0) return;

  room.cleanupTimer = setTimeout(() => {
    room.cleanupTimer = null;
    if (room.conns.size > 0) return;

    room.awareness.destroy();
    room.doc.destroy();
    rooms.delete(room.roomCode);
    console.log(`[winboos-server] room cleaned up after grace period: #${room.roomCode}`);
  }, ROOM_CLEANUP_GRACE_MS);
}

function closeConnection(room: RoomSession, conn: WebSocket): void {
  const meta = room.conns.get(conn);
  if (!meta) return;

  room.conns.delete(conn);

  const prevIpCount = ipConnectionCounts.get(meta.ip) ?? 0;
  if (prevIpCount <= 1) {
    ipConnectionCounts.delete(meta.ip);
  } else {
    ipConnectionCounts.set(meta.ip, prevIpCount - 1);
  }

  if (meta.controlledIds.size > 0) {
    awarenessProtocol.removeAwarenessStates(
      room.awareness,
      Array.from(meta.controlledIds),
      null,
    );
  }

  console.log(
    `[winboos-server] client left #${room.roomCode} (${room.conns.size} remaining)`,
  );

  if (room.conns.size === 0) {
    scheduleRoomCleanup(room);
  }
}

function checkRateLimit(meta: ConnectionMeta, byteLength: number): boolean {
  const now = Date.now();
  if (now - meta.rateWindowStart >= RATE_WINDOW_MS) {
    meta.rateWindowStart = now;
    meta.msgsInWindow = 0;
    meta.bytesInWindow = 0;
  }

  meta.msgsInWindow += 1;
  meta.bytesInWindow += byteLength;

  if (meta.msgsInWindow > MAX_MSGS_PER_SEC || meta.bytesInWindow > MAX_BYTES_PER_SEC) {
    meta.rateViolations += 1;
    return false;
  }
  return true;
}

function handleMessage(room: RoomSession, conn: WebSocket, meta: ConnectionMeta, raw: RawData): void {
  try {
    const message = rawDataToUint8Array(raw);
    if (message.byteLength > MAX_WS_PAYLOAD_BYTES) {
      conn.close(1009, 'Message too big');
      return;
    }

    if (!checkRateLimit(meta, message.byteLength)) {
      if (meta.rateViolations >= MAX_RATE_VIOLATIONS) {
        console.warn(`[winboos-server] closing rate-limited client in #${room.roomCode}`);
        conn.close(4429, 'Rate limit exceeded');
      }
      return;
    }

    const decoder = decoding.createDecoder(message);
    const messageType = decoding.readVarUint(decoder);

    switch (messageType) {
      case MESSAGE_SYNC: {
        // Guard room memory against unbounded Y.Doc growth
        if (message.byteLength > 16_384) {
          room.approxDocBytes = Y.encodeStateAsUpdate(room.doc).byteLength;
        }
        if (room.approxDocBytes + message.byteLength > MAX_ROOM_DOC_BYTES) {
          console.warn(`[winboos-server] room #${room.roomCode} reached Y.Doc size limit; dropping large update`);
          return;
        }

        const encoder = encoding.createEncoder();
        encoding.writeVarUint(encoder, MESSAGE_SYNC);
        syncProtocol.readSyncMessage(decoder, encoder, room.doc, conn);
        if (encoding.length(encoder) > 1) {
          sendBinary(conn, encoding.toUint8Array(encoder));
        }
        break;
      }

      case MESSAGE_AWARENESS: {
        // Awareness payloads carry cursor & presence metadata (including animated GIF cursors up to ~120 KB)
        if (message.byteLength > MAX_AWARENESS_PAYLOAD_BYTES) {
          return;
        }
        const update = decoding.readVarUint8Array(decoder);
        awarenessProtocol.applyAwarenessUpdate(room.awareness, update, conn);
        break;
      }

      case MESSAGE_QUERY_AWARENESS: {
        const states = room.awareness.getStates();
        if (states.size > 0) {
          const encoder = encoding.createEncoder();
          encoding.writeVarUint(encoder, MESSAGE_AWARENESS);
          encoding.writeVarUint8Array(
            encoder,
            awarenessProtocol.encodeAwarenessUpdate(room.awareness, Array.from(states.keys())),
          );
          sendBinary(conn, encoding.toUint8Array(encoder));
        }
        break;
      }

      default:
        break;
    }
  } catch (err) {
    console.error(`[winboos-server] failed to process message in #${room.roomCode}:`, err);
  }
}

function setSecurityHeaders(req: http.IncomingMessage, res: http.ServerResponse): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-site');

  const origin = req.headers.origin;
  if (origin && isAllowedOrigin(origin, req.headers.host)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
}

const server = http.createServer((req, res) => {
  setSecurityHeaders(req, res);

  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        status: 'ok',
        service: 'winboos-server',
        version: '0.3.2',
        activeRooms: rooms.size,
        totalConnections: getTotalConnections(),
      }),
    );
    return;
  }

  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Winboos 98 Server v0.3.2 - WebSocket + Yjs ativo.\n');
});

const wss = new WebSocketServer({
  noServer: true,
  maxPayload: MAX_WS_PAYLOAD_BYTES,
});

server.on('upgrade', (req, socket, head) => {
  if (!isAllowedOrigin(req.headers.origin, req.headers.host)) {
    rejectUpgrade(socket, 403, 'Forbidden origin');
    return;
  }

  const totalConns = getTotalConnections();
  if (totalConns >= MAX_TOTAL_CONNS) {
    rejectUpgrade(socket, 503, 'Server connection limit reached');
    return;
  }

  const clientIp = getClientIp(req);
  const currentIpConns = ipConnectionCounts.get(clientIp) ?? 0;
  if (currentIpConns >= MAX_CONNS_PER_IP) {
    rejectUpgrade(socket, 429, 'Too many connections from this IP');
    return;
  }

  const roomCode = parseRoomCodeFromUrl(req.url);
  const existingRoom = rooms.get(roomCode);
  if (!existingRoom && rooms.size >= MAX_ROOMS) {
    rejectUpgrade(socket, 503, 'Maximum active rooms reached');
    return;
  }
  if (existingRoom && existingRoom.conns.size >= MAX_CONNS_PER_ROOM) {
    rejectUpgrade(socket, 429, 'Room is full');
    return;
  }

  wss.handleUpgrade(req, socket, head, (ws) => {
    wss.emit('connection', ws, req);
  });
});

wss.on('connection', (conn, req) => {
  const roomCode = parseRoomCodeFromUrl(req.url);
  const clientIp = getClientIp(req);
  const room = getOrCreateRoom(roomCode);

  ipConnectionCounts.set(clientIp, (ipConnectionCounts.get(clientIp) ?? 0) + 1);

  const meta: ConnectionMeta = {
    ip: clientIp,
    controlledIds: new Set<number>(),
    isAlive: true,
    rateWindowStart: Date.now(),
    msgsInWindow: 0,
    bytesInWindow: 0,
    rateViolations: 0,
  };
  room.conns.set(conn, meta);

  console.log(
    `[winboos-server] client joined #${roomCode} (${room.conns.size} connected)`,
  );

  conn.on('pong', () => {
    meta.isAlive = true;
  });

  conn.on('message', (data) => {
    meta.isAlive = true;
    handleMessage(room, conn, meta, data);
  });

  conn.on('close', () => {
    closeConnection(room, conn);
  });

  conn.on('error', () => {
    closeConnection(room, conn);
  });

  // Initial Yjs sync step 1
  const syncEncoder = encoding.createEncoder();
  encoding.writeVarUint(syncEncoder, MESSAGE_SYNC);
  syncProtocol.writeSyncStep1(syncEncoder, room.doc);
  sendBinary(conn, encoding.toUint8Array(syncEncoder));

  // Initial awareness snapshot for existing participants
  const awarenessStates = room.awareness.getStates();
  if (awarenessStates.size > 0) {
    const awEncoder = encoding.createEncoder();
    encoding.writeVarUint(awEncoder, MESSAGE_AWARENESS);
    encoding.writeVarUint8Array(
      awEncoder,
      awarenessProtocol.encodeAwarenessUpdate(room.awareness, Array.from(awarenessStates.keys())),
    );
    sendBinary(conn, encoding.toUint8Array(awEncoder));
  }
});

const heartbeatInterval = setInterval(() => {
  for (const room of rooms.values()) {
    for (const [conn, meta] of room.conns.entries()) {
      if (!meta.isAlive) {
        conn.terminate();
        closeConnection(room, conn);
        continue;
      }
      meta.isAlive = false;
      try {
        conn.ping();
      } catch {
        conn.terminate();
        closeConnection(room, conn);
      }
    }
  }
}, HEARTBEAT_INTERVAL_MS);

wss.on('close', () => {
  clearInterval(heartbeatInterval);
});

server.listen(PORT, () => {
  console.log(
    `[winboos-server] v0.3.2 listening on http://localhost:${PORT} (ws://localhost:${PORT}/<roomCode>)`,
  );
});
