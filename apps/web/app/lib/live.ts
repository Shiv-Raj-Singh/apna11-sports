"use client";

/**
 * PUBLIC-002: live match updates — Socket.IO `/public` namespace,
 * `match:{id}:update` events; graceful fallback to 15 s polling
 * (realtime spec). Exposes `connected` so the UI can show a
 * "reconnecting" state instead of silently going stale (UX-002).
 */
import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { api, socketUrl } from "./api";
import type { PublicMatch } from "./types";

const POLL_MS = 15_000;

export function useLiveMatch(matchId: string, initial: PublicMatch) {
  const [match, setMatch] = useState(initial);
  const [connected, setConnected] = useState(false);
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    const apply = async () => {
      try {
        const fresh = await api.match(matchId);
        setMatch(fresh);
      } catch {
        /* keep last good state — polling retries */
      }
    };

    const socket = io(`${socketUrl()}/public`, {
      transports: ["websocket", "polling"],
      reconnectionDelayMax: 10_000,
    });
    socketRef.current = socket;
    socket.on("connect", () => {
      setConnected(true);
      socket.emit("subscribe", { matchId });
    });
    socket.on("disconnect", () => setConnected(false));
    socket.on(`match:${matchId}:update`, () => {
      // event carries card+version; refetch for the full public view
      void apply();
    });
    socket.on("connect_error", () => setConnected(false));

    const poll = setInterval(() => {
      if (!socket.connected) void apply();
    }, POLL_MS);

    return () => {
      clearInterval(poll);
      socket.emit("unsubscribe", { matchId });
      socket.disconnect();
      socketRef.current = null;
    };
  }, [matchId]);

  return { match, connected };
}
