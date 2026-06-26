import { createContext, useContext, useEffect, useRef, useState, useCallback } from "react";
import { UserContext } from "./UserContext";
import api from "../api";

export const SocketContext = createContext({});

export function SocketProvider({ children }) {
  const { user } = useContext(UserContext);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const wsRef = useRef(null);
  const reconnectTimer = useRef(null);
  const reconnectDelay = useRef(1000);
  const listenersRef = useRef(new Map());
  const mountedRef = useRef(true);

  const subscribe = useCallback((eventType, callback) => {
    if (!listenersRef.current.has(eventType)) {
      listenersRef.current.set(eventType, new Set());
    }
    listenersRef.current.get(eventType).add(callback);
    return () => listenersRef.current.get(eventType)?.delete(callback);
  }, []);

  useEffect(() => {
    if (!user) {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      clearTimeout(reconnectTimer.current);
      setNotifications([]);
      setUnreadCount(0);
      return;
    }

    api
      .get("/api/notifications/unread-count")
      .then(({ data }) => {
        if (mountedRef.current) setUnreadCount(data.count);
      })
      .catch(() => {});

    const token = localStorage.getItem("token");
    if (!token) return;

    function connectWs() {
      if (wsRef.current?.readyState === WebSocket.OPEN) return;

      const wsUrl =
        import.meta.env.VITE_URL.replace(/^http/, "ws") + "/ws?token=" + token;
      const ws = new WebSocket(wsUrl);

      ws.onopen = () => {
        reconnectDelay.current = 1000;
      };

      ws.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);

          if (message.id && message.type && message.message) {
            setNotifications((prev) => {
              if (prev.some((n) => n.id === message.id)) return prev;
              return [message, ...prev];
            });
            setUnreadCount((prev) => prev + 1);
          }

          const callbacks = listenersRef.current.get(message.type);
          if (callbacks) {
            callbacks.forEach((cb) => cb(message));
          }
        } catch {
          // ignore parse errors
        }
      };

      ws.onclose = () => {
        wsRef.current = null;
        if (!mountedRef.current) return;
        reconnectTimer.current = setTimeout(() => {
          reconnectDelay.current = Math.min(reconnectDelay.current * 2, 30000);
          connectWs();
        }, reconnectDelay.current);
      };

      ws.onerror = () => {
        ws.close();
      };

      wsRef.current = ws;
    }

    connectWs();

    return () => {
      clearTimeout(reconnectTimer.current);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [user]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  return (
    <SocketContext.Provider
      value={{
        socket: wsRef.current,
        notifications,
        setNotifications,
        unreadCount,
        setUnreadCount,
        subscribe,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
}
