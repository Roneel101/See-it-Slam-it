// Passes messages between the host phone and everyone else in one game.
// It keeps no game data: the host phone is still the referee.
import { DurableObject } from 'cloudflare:workers';

const ORIGINS = /^(https:\/\/roneel101\.github\.io|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?)$/;
const MAX_GUESTS = 20, MAX_MESSAGE = 32 * 1024, SILENT_MS = 90_000;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const code = url.pathname.slice(1);
    if (!/^[A-Z0-9]{1,8}$/.test(code)) return new Response('Letter Swat relay');
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    if (!ORIGINS.test(request.headers.get('Origin') || '')) return new Response('Forbidden', { status: 403 });
    return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(request);
  }
};

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    // answers keep-alive pings without waking the room
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  async fetch(request) {
    const url = new URL(request.url);
    const role = url.searchParams.get('role') === 'host' ? 'host' : 'guest';
    const key = (url.searchParams.get('key') || '').slice(0, 40);
    const [client, server] = Object.values(new WebSocketPair());
    const host = this.open('host')[0];

    // refusals are sent as close codes, which a browser can read
    const refuse = code => { server.accept(); server.close(code, 'refused'); };

    if (role === 'host') {
      if (host && host.deserializeAttachment().key !== key) refuse(4009); // code in use
      else {
        if (host) this.drop(host, 4001);
        // guests join afresh so the new host learns about each of them
        for (const g of this.open('guest')) this.drop(g, 4002);
        this.accept(server, { role, key });
        server.send(JSON.stringify({ t: 'ok' }));
      }
    } else if (!host) refuse(4004);
    else if (this.open('guest').length >= MAX_GUESTS) refuse(4008);
    else {
      const id = crypto.randomUUID();
      this.accept(server, { role, id });
      server.send(JSON.stringify({ t: 'ok' }));
      host.send(JSON.stringify({ t: 'join', id }));
    }
    if (!await this.ctx.storage.getAlarm()) await this.ctx.storage.setAlarm(Date.now() + 30_000);
    return new Response(null, { status: 101, webSocket: client });
  }

  accept(socket, info) {
    this.ctx.acceptWebSocket(socket, [info.role]);
    socket.serializeAttachment({ ...info, since: Date.now() });
  }
  open(role) {
    return this.ctx.getWebSockets(role).filter(s => s.readyState === 1 && !s.deserializeAttachment().gone);
  }
  // close a socket and tell the other side, once
  drop(socket, code = 1000) {
    const info = socket.deserializeAttachment();
    if (info.gone) return;
    socket.serializeAttachment({ ...info, gone: true });
    try { socket.close(code, 'bye'); } catch {}
    if (info.role === 'guest') this.open('host')[0]?.send(JSON.stringify({ t: 'leave', id: info.id }));
    else if (code !== 4001) for (const g of this.open('guest')) this.drop(g, 4002);
  }

  webSocketMessage(socket, text) {
    if (typeof text !== 'string' || text.length > MAX_MESSAGE) return this.drop(socket, 1009);
    let message;
    try { message = JSON.parse(text); } catch { return; }
    const info = socket.deserializeAttachment();
    if (info.gone) return;
    if (info.role === 'guest') {
      this.open('host')[0]?.send(JSON.stringify({ t: 'data', id: info.id, d: message.d }));
    } else {
      this.open('guest').find(g => g.deserializeAttachment().id === message.id)?.send(JSON.stringify({ d: message.d }));
    }
  }
  webSocketClose(socket) { this.drop(socket); }
  webSocketError(socket) { this.drop(socket); }

  // a locked phone can vanish without closing, so drop sockets that stop pinging
  async alarm() {
    for (const s of this.ctx.getWebSockets()) {
      const seen = this.ctx.getWebSocketAutoResponseTimestamp(s)?.getTime() ?? s.deserializeAttachment().since;
      if (Date.now() - seen > SILENT_MS) this.drop(s, 4000);
    }
    if (this.ctx.getWebSockets().some(s => s.readyState === 1)) await this.ctx.storage.setAlarm(Date.now() + 30_000);
  }
}
