import { auth } from '../lib/firebase.ts';
import { onAuthStateChanged } from 'firebase/auth';
import { useEffect, useRef, useState } from 'react';

export interface RealtimeEvent {
  type: string;
  channel?: string;
  payload?: Record<string, unknown>;
  timestamp?: string;
}

export function useRealtimeSocket(room: string, onEvent?: (event: RealtimeEvent) => void) {
  const [uid, setUid] = useState(auth.currentUser?.uid);
  useEffect(() => onAuthStateChanged(auth, user => setUid(user?.uid)), []);
  const [connected, setConnected] = useState(false);
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  useEffect(() => {
    if (!uid || !room.startsWith('branch:')) { setConnected(false); return; }
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let unmounted = false;

    const connect = () => {
      if (unmounted) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${protocol}//${window.location.host}/ws`;
      try {
        ws = new WebSocket(url);
      } catch {
        setConnected(false);
        return;
      }

      ws.onopen = async () => {
        try {
          const token = await auth.currentUser?.getIdToken();
          if (!unmounted && token && ws?.readyState === WebSocket.OPEN)
            ws.send(JSON.stringify({ type: 'authenticate', token, room }));
          else ws?.close();
        } catch { ws?.close(); }
      };

      ws.onmessage = (msg) => {
        try {
          const parsed = JSON.parse(String(msg.data)) as RealtimeEvent;
          if (parsed.type === 'connection:ready') setConnected(true);
          onEventRef.current?.(parsed);
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        setConnected(false);
        if (!unmounted) {
          reconnectTimer = setTimeout(connect, 3500);
        }
      };

      ws.onerror = () => {
        setConnected(false);
      };
    };

    connect();

    return () => {
      unmounted = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [room, uid]);

  return { connected };
}
