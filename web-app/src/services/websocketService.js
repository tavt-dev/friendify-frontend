import SockJS from 'sockjs-client';
import { Client } from '@stomp/stompjs';
import { getToken } from './localStorageService';
import { CONFIG } from '../config/apiConfig';

class WebSocketService {
  constructor() {
    this.client = null;
    this.isConnected = false;
    this.subscriptions = new Map();
    this.typingSubscriptions = new Map();
    this.messageHandlers = new Map();
    this.typingHandlers = new Map();
    this.connectionHandlers = new Set();
    this.connectCallbacks = new Set();
  }

  setConnected(connected) {
    this.isConnected = connected;
    this.connectionHandlers.forEach(handler => handler(connected));
  }

  connect(onConnect, onError) {
    if (this.getConnectionState()) { onConnect?.(); return; }
    if (onConnect) this.connectCallbacks.add(onConnect);
    // The widget and full chat page share one connection, including while it is starting.
    if (this.client) return;
    if (!getToken()) {
      this.connectCallbacks.clear();
      onError?.(new Error('No authentication token'));
      return;
    }
    const client = new Client({
      webSocketFactory: () => new SockJS(CONFIG.WS_URL),
      reconnectDelay: 3000,
      heartbeatIncoming: 4000,
      heartbeatOutgoing: 4000,
      beforeConnect: () => client.configure({ connectHeaders: { Authorization: `Bearer ${getToken()}` } }),
      onConnect: () => {
        if (this.client !== client) return;
        this.subscriptions.clear();
        this.typingSubscriptions.clear();
        for (const id of this.messageHandlers.keys()) this.ensureSubscription(id, false);
        for (const id of this.typingHandlers.keys()) this.ensureSubscription(id, true);
        client.subscribe('/user/queue/errors', message => onError?.(new Error(message.body || 'Server error')));
        this.setConnected(true);
        this.connectCallbacks.forEach(callback => callback());
        this.connectCallbacks.clear();
      },
      onWebSocketClose: () => {
        if (this.client !== client) return;
        this.subscriptions.clear();
        this.typingSubscriptions.clear();
        this.setConnected(false);
      },
      onStompError: frame => onError?.(new Error(frame.headers?.message || frame.body || 'STOMP error')),
      onWebSocketError: () => onError?.(new Error('WebSocket connection error')),
    });
    this.client = client;
    client.configure({ connectHeaders: { Authorization: `Bearer ${getToken()}` } });
    client.activate();
  }

  disconnect() {
    const client = this.client;
    this.client = null;
    this.subscriptions.clear();
    this.typingSubscriptions.clear();
    this.messageHandlers.clear();
    this.typingHandlers.clear();
    this.connectCallbacks.clear();
    this.setConnected(false);
    client?.deactivate();
  }

  ensureSubscription(id, typing) {
    const subscriptions = typing ? this.typingSubscriptions : this.subscriptions;
    const handlers = typing ? this.typingHandlers : this.messageHandlers;
    if (!this.client?.connected || subscriptions.has(id) || !handlers.get(id)?.size) return;
    const subscription = this.client.subscribe(`/topic/conversation/${id}${typing ? '/typing' : ''}`, message => {
      try {
        const data = JSON.parse(message.body);
        handlers.get(id)?.forEach(handler => {
          try { handler(data); } catch (error) { console.error('Chat event handler failed:', error); }
        });
      } catch (error) { console.error('Invalid chat event:', error); }
    });
    subscriptions.set(id, subscription);
  }

  subscribe(id, handler, typing) {
    const handlers = typing ? this.typingHandlers : this.messageHandlers;
    if (!handlers.has(id)) handlers.set(id, new Set());
    handlers.get(id).add(handler);
    this.ensureSubscription(id, typing);
    // Each consumer owns only its callback. Closing the widget must not unsubscribe the page.
    return { unsubscribe: () => {
      handlers.get(id)?.delete(handler);
      if (!handlers.get(id)?.size) this.unsubscribe(id, typing);
    } };
  }

  unsubscribe(id, typing) {
    const subscriptions = typing ? this.typingSubscriptions : this.subscriptions;
    const handlers = typing ? this.typingHandlers : this.messageHandlers;
    try { subscriptions.get(id)?.unsubscribe(); } catch { /* Transport may already be closed. */ }
    subscriptions.delete(id);
    handlers.delete(id);
  }

  subscribeToMessages(id, handler) { return this.subscribe(id, handler, false); }
  subscribeToTyping(id, handler) { return this.subscribe(id, handler, true); }
  unsubscribeFromMessages(id) { this.unsubscribe(id, false); }
  unsubscribeFromTyping(id) { this.unsubscribe(id, true); }

  sendMessage(conversationId, message) {
    if (!this.getConnectionState()) throw new Error('WebSocket not connected');
    this.client.publish({ destination: '/app/chat.sendMessage', body: JSON.stringify({ conversationId, message }) });
  }

  sendTypingIndicator(conversationId, userId, isTyping) {
    if (!this.getConnectionState()) return;
    this.client.publish({ destination: '/app/chat.typing', body: JSON.stringify({ conversationId, userId, isTyping }) });
  }

  onConnectionChange(handler) {
    this.connectionHandlers.add(handler);
    handler(this.isConnected);
  }
  offConnectionChange(handler) { this.connectionHandlers.delete(handler); }
  getConnectionState() { return Boolean(this.isConnected && this.client?.connected); }
}

export const websocketService = new WebSocketService();
export default websocketService;
