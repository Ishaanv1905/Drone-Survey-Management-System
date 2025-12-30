const http = require("http");
const { Server } = require("socket.io");
const app = require("./app");

const server = http.createServer(app);

const io = new Server(server, {
  cors: { origin: "*" },
});

// Attach io to app (NOT to req here)
app.set("io", io);

io.on("connection", (socket) => {
  console.log("WebSocket client connected");

  socket.on("disconnect", () => {
    console.log("WebSocket client disconnected");
  });
});

module.exports = { server };
