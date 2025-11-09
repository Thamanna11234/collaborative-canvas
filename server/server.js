const express = require("express");
const http = require("http");
const path = require("path");
const { Server } = require("socket.io");
const { RoomManager } = require("./rooms");
const { DrawingState } = require("./drawing-state");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;
app.use(express.static(path.join(__dirname, "..", "client")));

const rooms = new RoomManager(); // manages clients per room
const drawing = new DrawingState(); // single-room authoritative drawing (simple demo)

// If you want multiple rooms, adapt drawing per room. For submission scope we keep one room "lobby".
io.on("connection", (socket) => {
  const roomId = "lobby";
  const name = `User-${socket.id.slice(0,5)}`;
  const color = drawing.assignColor(socket.id);

  socket.join(roomId);
  rooms.addClient(roomId, socket.id, { name, color });

  // send initial state to the new client
  socket.emit("init", { strokes: drawing.getStrokes(), clients: rooms.getClients(roomId) });

  // broadcast updated user list
  io.to(roomId).emit("clients", rooms.getClients(roomId));

  // live streamed segments for preview
  socket.on("stroke_segment", (payload) => {
    // payload: { roomId, strokeId, x, y, brush }
    socket.to(roomId).emit("stroke_segment", { socketId: socket.id, ...payload, user: name, color });
  });

  // stroke_end: client commits full stroke (segments + brush)
  socket.on("stroke_end", (payload) => {
    // payload: { roomId, strokeId, brush, segments }
    drawing.appendStroke(payload.strokeId, payload.brush, payload.segments, name, socket.id);
    // broadcast authoritative state (full strokes) to all clients
    io.to(roomId).emit("state_update", { strokes: drawing.getStrokes() });
  });

  socket.on("undo", ({ roomId }) => {
    drawing.undo();
    io.to(roomId).emit("state_update", { strokes: drawing.getStrokes() });
  });

  socket.on("redo", ({ roomId }) => {
    drawing.redo();
    io.to(roomId).emit("state_update", { strokes: drawing.getStrokes() });
  });

  socket.on("clear", ({ roomId }) => {
    drawing.clear();
    io.to(roomId).emit("cleared");
  });

  socket.on("cursor", ({ roomId, x, y }) => {
    socket.to(roomId).emit("cursor", { socketId: socket.id, x, y, name, color });
  });

  socket.on("disconnecting", () => {
    rooms.removeClient(roomId, socket.id);
    io.to(roomId).emit("clients", rooms.getClients(roomId));
  });
});

server.listen(PORT, () => console.log(`Server running at http://localhost:${PORT}`));
