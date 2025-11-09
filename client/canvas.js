// canvas.js
const socket = window.APP_SOCKET;

const base = document.getElementById('base');
const preview = document.getElementById('preview');
const cursorLayer = document.getElementById('cursorLayer');
const baseCtx = base.getContext('2d');
const previewCtx = preview.getContext('2d');
const cursorCtx = cursorLayer.getContext('2d');

const brushBtn = document.getElementById('brushBtn');
const eraserBtn = document.getElementById('eraserBtn');
const colorInput = document.getElementById('color');
const sizeInput = document.getElementById('size');
const undoBtn = document.getElementById('undoBtn');
const redoBtn = document.getElementById('redoBtn');
const clearBtn = document.getElementById('clearBtn');

let tool = 'brush';
brushBtn.classList.add('active');
brushBtn.onclick = () => { tool = 'brush'; brushBtn.classList.add('active'); eraserBtn.classList.remove('active'); };
eraserBtn.onclick = () => { tool = 'eraser'; eraserBtn.classList.add('active'); brushBtn.classList.remove('active'); };

const ROOM = 'lobby';

// DPR-aware resize
function resizeAll() {
  const rect = base.parentElement.getBoundingClientRect();
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  base.width = Math.round(rect.width * dpr);
  base.height = Math.round(rect.height * dpr);
  preview.width = base.width;
  preview.height = base.height;
  cursorLayer.width = base.width;
  cursorLayer.height = base.height;
  base.style.width = preview.style.width = cursorLayer.style.width = rect.width + 'px';
  base.style.height = preview.style.height = cursorLayer.style.height = rect.height + 'px';
  baseCtx.setTransform(dpr,0,0,dpr,0,0);
  previewCtx.setTransform(dpr,0,0,dpr,0,0);
  cursorCtx.setTransform(dpr,0,0,dpr,0,0);
  redrawFromStrokes();
}
window.addEventListener('resize', resizeAll);
resizeAll();

// local state
let drawing = false;
let currentStrokeId = null;
let currentPoints = [];
let currentBrush = null;
let strokes = []; // authoritative strokes from server
let cursors = new Map(); // socketId -> {x,y,name,color,lastTs}

// helpers
function posFromEvent(e, el) {
  const r = el.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

function drawStrokeOnCtx(ctx, stroke) {
  if (!stroke || !Array.isArray(stroke.segments) || stroke.segments.length === 0) return;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = stroke.brush.color;
  ctx.lineWidth = stroke.brush.size;
  ctx.beginPath();
  const s = stroke.segments;
  ctx.moveTo(s[0].x, s[0].y);
  for (let i = 1; i < s.length; ++i) ctx.lineTo(s[i].x, s[i].y);
  ctx.stroke();
  ctx.restore();
}

function redrawFromStrokes() {
  baseCtx.clearRect(0,0,base.width,base.height);
  for (const st of strokes) drawStrokeOnCtx(baseCtx, st);
}

// preview drawing while local drawing or remote previews
function renderPreview() {
  previewCtx.clearRect(0,0,preview.width,preview.height);
  // remote ephemeral previews are appended to strokes as temporary entries by server streaming events (we handle server-sent stroke_segment separately)
  // draw local in-progress
  if (currentPoints.length >= 2) {
    previewCtx.save();
    previewCtx.lineJoin='round';
    previewCtx.lineCap='round';
    previewCtx.strokeStyle = currentBrush.color;
    previewCtx.lineWidth = currentBrush.size;
    previewCtx.beginPath();
    previewCtx.moveTo(currentPoints[0].x, currentPoints[0].y);
    for (let i=1;i<currentPoints.length;i++) previewCtx.lineTo(currentPoints[i].x, currentPoints[i].y);
    previewCtx.stroke();
    previewCtx.restore();
  }
}

// cursor rendering
function renderCursors() {
  cursorCtx.clearRect(0,0,cursorLayer.width,cursorLayer.height);
  const now = Date.now();
  for (const [id, c] of cursors) {
    if (now - c.lastTs > 3000) continue;
    cursorCtx.beginPath();
    cursorCtx.fillStyle = c.color || '#000';
    cursorCtx.arc(c.x, c.y, 6, 0, Math.PI*2);
    cursorCtx.fill();
    cursorCtx.font = '12px sans-serif';
    cursorCtx.fillStyle = '#000';
    cursorCtx.fillText(c.name || '', c.x + 8, c.y + 4);
  }
  requestAnimationFrame(renderCursors);
}
renderCursors();

// Pointer handlers
preview.addEventListener('pointerdown', (e) => {
  preview.setPointerCapture(e.pointerId);
  drawing = true;
  currentStrokeId = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2,8);
  currentPoints = [];
  currentBrush = { color: tool === 'eraser' ? '#ffffff' : colorInput.value, size: Number(sizeInput.value) };
  const p = posFromEvent(e, preview);
  currentPoints.push(p);
  // broadcast initial segment
  socket.emit('stroke_segment', { roomId: ROOM, strokeId: currentStrokeId, x: p.x, y: p.y, brush: currentBrush });
  renderPreview();
});

preview.addEventListener('pointermove', (e) => {
  const p = posFromEvent(e, preview);
  socket.emit('cursor', { roomId: ROOM, x: p.x, y: p.y });
  if (!drawing) return;
  currentPoints.push(p);
  // send live segment
  socket.emit('stroke_segment', { roomId: ROOM, strokeId: currentStrokeId, x: p.x, y: p.y, brush: currentBrush });
  renderPreview();
});

preview.addEventListener('pointerup', (e) => {
  if (!drawing) return;
  drawing = false;
  // commit stroke to server
  socket.emit('stroke_end', { roomId: ROOM, strokeId: currentStrokeId, brush: currentBrush, segments: currentPoints });
  // optimistically append locally
  strokes.push({ id: currentStrokeId, brush: currentBrush, segments: currentPoints.slice(), user: 'me' });
  currentStrokeId = null;
  currentPoints = [];
  redrawFromStrokes();
  renderPreview();
});

preview.addEventListener('pointercancel', () => {
  drawing = false;
  currentStrokeId = null;
  currentPoints = [];
  renderPreview();
});

// Socket handlers
socket.on('init', ({ strokes: serverStrokes, clients }) => {
  strokes = serverStrokes || [];
  redrawFromStrokes();
  // clients handled by main.js UI
});

socket.on('stroke_segment', ({ socketId, strokeId, x, y, brush, user }) => {
  // For live preview from others: find placeholder stroke or create one
  let s = strokes.find(st => st.id === strokeId);
  if (!s) {
    s = { id: strokeId, brush, segments: [], user };
    strokes.push(s);
  }
  s.segments.push({ x, y });
  // draw only last segment for performance
  const segs = s.segments;
  if (segs.length >= 2) {
    const a = segs[segs.length - 2], b = segs[segs.length - 1];
    // draw on base for immediate preview
    baseCtx.save();
    baseCtx.lineJoin='round'; baseCtx.lineCap='round';
    baseCtx.strokeStyle = brush.color; baseCtx.lineWidth = brush.size;
    baseCtx.beginPath(); baseCtx.moveTo(a.x, a.y); baseCtx.lineTo(b.x, b.y); baseCtx.stroke();
    baseCtx.restore();
  }
});

socket.on('state_update', ({ strokes: serverStrokes }) => {
  strokes = serverStrokes || [];
  redrawFromStrokes();
});

socket.on('cleared', () => {
  strokes = [];
  redrawFromStrokes();
});

socket.on('cursor', ({ socketId, x, y, name, color }) => {
  cursors.set(socketId, { x, y, name, color, lastTs: Date.now() });
  // cleanup later by renderCursors
});

// buttons
undoBtn.onclick = () => socket.emit('undo', { roomId: ROOM });
redoBtn.onclick = () => socket.emit('redo', { roomId: ROOM });
clearBtn.onclick = () => socket.emit('clear', { roomId: ROOM });
