import http from 'node:http';
import { WebSocketServer, WebSocket, type RawData } from 'ws';
import * as Y from 'yjs';
import * as syncProtocol from 'y-protocols/sync';
import * as awarenessProtocol from 'y-protocols/awareness';
import * as encoding from 'lib0/encoding';
import * as decoding from 'lib0/decoding';
import { sanitizeRoomCode } from '@winboos/shared';

const PORT = Number(process.env.PORT ?? 3001);
const HEARTBEAT_INTERVAL_MS = 30_000;
const ROOM_CLEANUP_GRACE_MS = 5 * 60_000;

const MESSAGE_SYNC = 0;
const MESSAGE_AWARENESS = 1;
const MESSAGE_QUERY_AWARENESS = 3;

interface ConnectionMeta {
  controlledIds: Set<number>;
  isAlive: boolean;
}

interface RoomSession {
  roomCode: string;
  doc: Y.Doc;
  awareness: awarenessProtocol.Awareness;
  conns: Map<WebSocket, ConnectionMeta>;
  cleanupTimer: NodeJS.Timeout | null;
}

const rooms = new Map<string, RoomSession>();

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
  };

  doc.on('update', (update: Uint8Array, origin: unknown) => {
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
        sendBinary(conn, message);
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

function handleMessage(room: RoomSession, conn: WebSocket, raw: RawData): void {
  try {
    const message = rawDataToUint8Array(raw);
    const decoder = decoding.createDecoder(message);
    const messageType = decoding.readVarUint(decoder);

    switch (messageType) {
      case MESSAGE_SYNC: {
        const encoder = encoding.createEncoder();
        encoding.writeVarUint(encoder, MESSAGE_SYNC);
        syncProtocol.readSyncMessage(decoder, encoder, room.doc, conn);
        if (encoding.length(encoder) > 1) {
          sendBinary(conn, encoding.toUint8Array(encoder));
        }
        break;
      }

      case MESSAGE_AWARENESS: {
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

function getTotalConnections(): number {
  let total = 0;
  for (const room of rooms.values()) {
    total += room.conns.size;
  }
  return total;
}

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');

  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        status: 'ok',
        service: 'winboos-server',
        version: '0.2.0',
        activeRooms: rooms.size,
        totalConnections: getTotalConnections(),
      }),
    );
    return;
  }

  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Winboos 98 Server v0.2.0 - WebSocket + Yjs ativo.\n');
});

const wss = new WebSocketServer({ server });

wss.on('connection', (conn, req) => {
  const roomCode = parseRoomCodeFromUrl(req.url);
  const room = getOrCreateRoom(roomCode);

  const meta: ConnectionMeta = {
    controlledIds: new Set<number>(),
    isAlive: true,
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
    handleMessage(room, conn, data);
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
  console.log(`[winboos-server] v0.2.0 listening on http://localhost:${PORT} (ws://localhost:${PORT}/<roomCode>)`);
});
