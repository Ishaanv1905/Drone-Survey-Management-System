import { io } from "socket.io-client";
import { API_URL } from "./config";

// Single shared WebSocket connection with reconnection logic
const socket = io(API_URL, {
  reconnection: true,
  reconnectionDelay: 1000,
  reconnectionDelayMax: 5000,
  reconnectionAttempts: Infinity,
  timeout: 20000,
});

// Connection state tracking
let isConnected = false;

socket.on("connect", () => {
  isConnected = true;
  console.log("WebSocket connected");
});

socket.on("disconnect", (reason) => {
  isConnected = false;
  console.log("WebSocket disconnected:", reason);
  
  if (reason === "io server disconnect") {
    // Server disconnected, manually reconnect
    socket.connect();
  }
});

socket.on("connect_error", (error) => {
  console.error("WebSocket connection error:", error);
});

socket.on("reconnect", (attemptNumber) => {
  console.log(`WebSocket reconnected after ${attemptNumber} attempts`);
});

socket.on("reconnect_attempt", (attemptNumber) => {
  console.log(`WebSocket reconnection attempt ${attemptNumber}`);
});

socket.on("reconnect_failed", () => {
  console.error("WebSocket reconnection failed");
});

export default socket;
export { isConnected };
