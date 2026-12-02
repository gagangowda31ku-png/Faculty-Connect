import { Server as HttpServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { adminAuth } from '../lib/firebase-admin.ts';
import { getOrCreateUser } from '../db/users.ts';

interface ConnectedClient {
  ws: WebSocket;
  userId: number | null;
  role: string | null;
}

class RealtimeHub {
  private wss: WebSocketServer | null = null;
  private clients = new Set<ConnectedClient>();

  attach(server: HttpServer) {
    if (this.wss) return;
    this.wss = new WebSocketServer({ server, path: '/ws' });

    this.wss.on('connection', (ws) => {
      const client: ConnectedClient = { ws, userId: null, role: null };
      this.clients.add(client);

      ws.on('message', async (raw) => {
        try {
          const msg = JSON.parse(raw.toString());
          if (msg?.type === 'auth' && typeof msg.token === 'string') {
            const decoded = await adminAuth.verifyIdToken(msg.token);
            const email = decoded.email || `${decoded.uid}@campus.edu`;
            const name = decoded.name || email.split('@')[0] || 'User';
            const dbUser = await getOrCreateUser(decoded.uid, email, name);
            client.userId = dbUser.id;
            client.role = dbUser.role;
            ws.send(
              JSON.stringify({
                type: 'auth:ack',
                payload: { userId: dbUser.id, role: dbUser.role },
              })
            );
          }
        } catch {
          // Ignore malformed or expired socket auth frames
        }
      });

      ws.on('close', () => {
        this.clients.delete(client);
      });

      ws.on('error', () => {
        this.clients.delete(client);
      });
    });
  }

  broadcast(type: string, payload: unknown) {
    const message = JSON.stringify({ type, payload, timestamp: new Date().toISOString() });
    for (const client of this.clients) {
      if (client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(message);
      }
    }
  }

  sendToUser(userId: number, type: string, payload: unknown) {
    const message = JSON.stringify({ type, payload, timestamp: new Date().toISOString() });
    for (const client of this.clients) {
      if (client.userId === userId && client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(message);
      }
    }
  }
}

export const realtimeHub = new RealtimeHub();
