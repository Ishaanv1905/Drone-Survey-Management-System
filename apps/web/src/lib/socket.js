import { useEffect, useEffectEvent, useSyncExternalStore } from "react";
import { io } from "socket.io-client";
import { API_URL } from "./config";

// One connection for the whole app. Socket.IO reconnects by itself.
export const socket = io(API_URL);

// Calls `handler` whenever the server sends `event`, for as long as the
// component is on screen.
export function useSocketEvent(event, handler) {
  const onEvent = useEffectEvent(handler);

  useEffect(() => {
    const listener = (data) => onEvent(data);
    socket.on(event, listener);
    return () => socket.off(event, listener);
  }, [event]);
}

function subscribe(onChange) {
  socket.on("connect", onChange);
  socket.on("disconnect", onChange);
  return () => {
    socket.off("connect", onChange);
    socket.off("disconnect", onChange);
  };
}

export function useIsConnected() {
  return useSyncExternalStore(subscribe, () => socket.connected);
}
