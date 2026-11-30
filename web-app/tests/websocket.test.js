import { beforeEach, afterEach, expect, it, vi } from 'vitest';
const { clients, sockets } = vi.hoisted(() => ({ clients: [], sockets: [] }));
vi.mock('@stomp/stompjs', () => ({ Client: class {
  constructor(options) { this.options = options; clients.push(this); this.connected = false;
    this.activate = vi.fn(); this.deactivate = vi.fn(); this.configure = vi.fn(); this.subscribe = vi.fn(() => ({ unsubscribe: vi.fn() })); }
} }));
vi.mock('sockjs-client', () => ({ default: class { constructor(url) { sockets.push(url); } } }));
import { websocketService as service } from '../src/services/websocketService';
beforeEach(() => {
  vi.stubGlobal('localStorage', { getItem: () => 'token' });
  service.connect();
});
afterEach(() => { service.disconnect(); clients.length = 0; sockets.length = 0; vi.unstubAllGlobals(); });
it('creates a fresh SockJS transport on each attempt and uses gateway', () => {
  const client = clients[0];
  const first = client.options.webSocketFactory(); const second = client.options.webSocketFactory();
  expect(first).not.toBe(second);
  expect(sockets).toEqual(['/api/v1/chat/ws', '/api/v1/chat/ws']);
});
it('delivers each incoming message exactly once', () => {
  const client = clients[0]; client.connected = true;
  const handler = vi.fn(); service.subscribeToMessages('c', handler);
  const callback = client.subscribe.mock.calls.at(-1)[1];
  callback({ body: JSON.stringify({ id: 'm', message: 'hello' }) });
  expect(handler).toHaveBeenCalledTimes(1);
});
it('delivers each typing event exactly once', () => {
  const client = clients[0]; client.connected = true;
  const handler = vi.fn(); service.subscribeToTyping('c', handler);
  client.subscribe.mock.calls.at(-1)[1]({ body: '{"isTyping":true}' });
  expect(handler).toHaveBeenCalledTimes(1);
});
it('deactivates even when a connection is still pending', () => {
  const client = clients[0]; service.disconnect();
  expect(client.deactivate).toHaveBeenCalledTimes(1);
});

it('cancels scheduled reconnects after explicit logout/disconnect', () => {
  vi.useFakeTimers();
  try {
    const client = clients[0];
    client.options.onWebSocketClose({ code: 1006, reason: 'network lost' });
    service.disconnect();
    vi.runAllTimers();
    expect(clients).toHaveLength(1);
  } finally { vi.useRealTimers(); }
});
