import { io } from "socket.io-client";

// Single shared WebSocket connection
const socket = io("http://localhost:3000");

export default socket;
