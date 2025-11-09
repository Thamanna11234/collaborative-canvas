# Architecture

## Components
- Client: static files in `client/` (index.html, css, canvas logic)
- Server: `server/server.js` (Express + Socket.io)
- State: `server/drawing-state.js` manages committed strokes and undo/redo
- Rooms: `server/rooms.js` manages connected clients per room

## Data flow
1. Client streams segments via `stroke_segment` to server (for live preview).
2. On finish, client sends `stroke_end` with full segments; server appends to authoritative strokes and broadcasts `state_update`.
3. Server handles `undo`, `redo`, `clear` and broadcasts `state_update`/`cleared`.
4. New clients receive `init` with current strokes.

## Undo/Redo strategy
- Server keeps committed stroke list and a redo stack.
- Undo pops last stroke into redo stack and broadcasts updated state.
- Redo pops redo stack into committed list and broadcasts updated state.

## Conflict resolution
- Server is authoritative; op-order defines stacking. Later strokes are drawn on top.
