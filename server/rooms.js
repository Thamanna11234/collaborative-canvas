class RoomManager {
  constructor() {
    // map roomId -> Map(socketId -> {name, color})
    this._rooms = new Map();
  }

  _ensure(roomId) {
    if (!this._rooms.has(roomId)) this._rooms.set(roomId, new Map());
    return this._rooms.get(roomId);
  }

  addClient(roomId, socketId, meta) {
    const room = this._ensure(roomId);
    room.set(socketId, meta);
  }

  removeClient(roomId, socketId) {
    const room = this._ensure(roomId);
    room.delete(socketId);
  }

  getClients(roomId) {
    const room = this._ensure(roomId);
    return Array.from(room.entries()).map(([id, meta]) => ({ id, ...meta }));
  }
}

module.exports = { RoomManager };
