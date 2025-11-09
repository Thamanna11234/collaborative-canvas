// Simple server-side drawing state with undo/redo support (single room).
class DrawingState {
  constructor() {
    this.strokes = []; // committed strokes
    this.redoStack = [];
    this.userColors = {}; // socketId -> color
    this._colorHue = 0;
  }

  assignColor(socketId) {
    // simple color assignment
    const color = `hsl(${this._colorHue % 360}, 75%, 50%)`;
    this._colorHue += 40;
    this.userColors[socketId] = color;
    return color;
  }

  appendStroke(id, brush, segments, userName, userId) {
    const stroke = { id, brush, segments: Array.isArray(segments) ? segments : [], userName, userId, ts: Date.now() };
    this.strokes.push(stroke);
    this.redoStack = []; // clear redo when new op
    return stroke;
  }

  getStrokes() {
    // return copy to avoid mutation
    return this.strokes.map(s => ({ ...s, segments: s.segments.slice() }));
  }

  undo() {
    if (this.strokes.length === 0) return null;
    const op = this.strokes.pop();
    this.redoStack.push(op);
    return op;
  }

  redo() {
    if (this.redoStack.length === 0) return null;
    const op = this.redoStack.pop();
    this.strokes.push(op);
    return op;
  }

  clear() {
    this.strokes = [];
    this.redoStack = [];
  }
}

module.exports = { DrawingState };
