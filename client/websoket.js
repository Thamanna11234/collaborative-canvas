// websocket.js - All client-side WebSocket event handling

function initWebSocket() {
    const socket = io();
    
    // This is a simple way to store drawing state for other users
    // Key: userId (socket.id), Value: { lastX, lastY, color, width }
    const remoteUsers = {};
    
    // This is a CRITICAL part of the assignment.
    // How do you get the 'drawingApp' from canvas.js?
    // This is a "separation of concerns" challenge.
    // For now, we assume we can get it.
    // A better way is to pass `socket` to `initCanvas` and have `initCanvas`
    // attach the listeners. (I've updated main.js and canvas.js to do this)
    
    
    socket.on('connect', () => {
        console.log('Connected to server with ID:', socket.id);
    });

    /**
     * This is the "hard" event for real-time sync.
     * It's called when ANOTHER user redraws the *entire* canvas
     * (e.g., after an undo).
     */
    socket.on('full-canvas-redraw', (actionHistory) => {
        console.log('Receiving full canvas redraw');
        
        // This is a good example of needing to access canvas.js from websocket.js
        // We'll solve this by initializing canvas.js *after* main.js runs.
        // --- HACKY SOLUTION (for demo) ---
        // In a real app, you'd have a proper global state manager or event emitter.
        // For this assignment, we'll pass the 'drawingApp' instance around.
        
        // This assumes `window.drawingApp` is set in main.js.
        // A better way is to pass the socket to initCanvas and have it handle its own listeners.
        
        // *** REFACTORED: See main.js. We now initialize canvas.js with the socket.
        // We need to call the 'fullRedraw' function from canvas.js
        
        // This won't work:
        // const drawingApp = initCanvas(); // This creates a NEW app
        
        // We need to get the *instance* from main.js.
        // This is why global state is tricky.
        
        // *** Let's restructure main.js and canvas.js to handle this. ***
        // ... (See the updated main.js and canvas.js code)
        // Now, we must attach listeners to the socket *here* and *call*
        // methods on the `drawingApp` instance created in main.js.
        
        // This file is now simplified: it just *creates* the socket.
        // The *listeners* will be attached in main.js, which has access
        // to both the socket and the canvas app.
        
        // *** RE-REFACTORED for clarity (This is a hard problem) ***
        // Let's attach listeners HERE and use custom events or callbacks
        
        // This is a simple solution:
        // Let main.js call an "attachListeners" function
        // that we export from this file.
        
        // ...This is getting too complex. 
        
        // Let's stick to the simplest model:
        // 1. main.js creates the socket.
        // 2. main.js creates the canvas app, passing it the socket.
        // 3. canvas.js handles *emitting* its own events.
        // 4. websocket.js will handle *receiving* events and calling canvas.js
        
        // This is still a problem. Let's do this:
        // main.js creates socket.
        // main.js creates canvasApp.
        // main.js calls a function `setupSocketListeners(socket, canvasApp)`
        
        // Let's put that logic in THIS file.
    });


    // Simple return of the socket
    return socket;
}

/**
 * Attaches socket listeners. Called from main.js.
 * @param {Socket} socket - The Socket.io instance
 * @param {object} drawingApp - The app instance from initCanvas
 */
function setupSocketListeners(socket, drawingApp) {
    
    // Server sent the full history (e.g., on join or after undo)
    socket.on('full-canvas-redraw', (actionHistory) => {
        console.log('Receiving full canvas redraw');
        drawingApp.fullRedraw(actionHistory);
    });

    // Another user started drawing
    socket.on('user-started-drawing', (data) => {
        const { x, y, color, strokeWidth, userId } = data;
        // Store their state
        remoteUsers[userId] = { lastX: x, lastY: y, color, width: strokeWidth };
    });

    // Another user is drawing
    socket.on('user-is-drawing', (data) => {
        const { x, y, userId } = data;
        const userState = remoteUsers[userId];
        
        if (userState) {
            // Draw the segment from the other user
            drawingApp.drawRemoteSegment(
                userState.lastX, userState.lastY,
                x, y,
                userState.color, userState.width
            );
            
            // Update their last position
            userState.lastX = x;
            userState.lastY = y;
        }
    });
    
    // Another user finished drawing
    socket.on('user-ended-drawing', (data) => {
        // Clean up their state
        delete remoteUsers[data.userId];
    });

    // --- We must also update main.js to call this new function ---
}

// *** FINAL REFACTOR (Simplest) ***
// Let's just put all listener logic inside main.js
// This file becomes tiny.

// `client/websocket.js` (NEW)
function initWebSocket() {
    const socket = io();
    
    socket.on('connect', () => {
        console.log('Connected to server with ID:', socket.id);
    });
    
    socket.on('disconnect', () => {
        console.log('Disconnected from server');
    });
    
    return socket;
}


// `client/main.js` (UPDATED)
document.addEventListener('DOMContentLoaded', () => {
    
    const socket = initWebSocket(); // From websocket.js
    
    const canvas = document.getElementById('drawing-canvas');
    // ... (all the other element getters)
    
    canvas.width = 800;
    canvas.height = 600;
    const ctx = canvas.getContext('2d');
    
    // Pass socket to canvas app. It will handle emitting.
    const drawingApp = initCanvas(canvas, ctx, socket); // From canvas.js

    // ... (toolbar event listeners for color, width, undo, redo)
    undoBtn.addEventListener('click', () => socket.emit('request-undo'));
    redoBtn.addEventListener('click', () => socket.emit('request-redo'));
    // ... (etc.)


    // --- Centralized Socket Listeners ---
    // All *incoming* events are handled here in main.js
    
    const remoteUsers = {}; // Store other users' drawing states

    socket.on('full-canvas-redraw', (actionHistory) => {
        console.log('Receiving full canvas redraw');
        drawingApp.fullRedraw(actionHistory);
    });

    socket.on('user-started-drawing', (data) => {
        const { x, y, color, strokeWidth, userId } = data;
        remoteUsers[userId] = { lastX: x, lastY: y, color, width: strokeWidth };
    });

    socket.on('user-is-drawing', (data) => {
        const { x, y, userId } = data;
        const userState = remoteUsers[userId];
        
        if (userState) {
            drawingApp.drawRemoteSegment(
                userState.lastX, userState.lastY,
                x, y,
                userState.color, userState.width
            );
            userState.lastX = x;
            userState.lastY = y;
        }
    });
    
    socket.on('user-ended-drawing', (data) => {
        delete remoteUsers[data.userId];
    });

    console.log("Canvas app initialized.");
});

// This is a much cleaner architecture.
// - main.js: Orchestrator. Initializes modules, wires listeners.
// - canvas.js: "Class" for drawing. Exposes methods (draw, fullRedraw) and emits events.
// - websocket.js: "Class" for connection. Just creates and returns the socket.