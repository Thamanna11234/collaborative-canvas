// main.js: app init, user join and UI wiring
const socket = io(); // global socket
window.APP_SOCKET = socket; // canvas.js will use this global

// simple name prompt (keeps it short)
const name = localStorage.getItem("cc_name") || prompt("Your name?") || `Guest`;
localStorage.setItem("cc_name", name);

// update users list from server
socket.on("clients", (clients) => {
  const ul = document.getElementById("users");
  ul.innerHTML = "";
  clients.forEach((c) => {
    const li = document.createElement("li");
    const sw = document.createElement("span");
    sw.style.display = "inline-block"; sw.style.width = "12px"; sw.style.height = "12px"; sw.style.background = c.color || "#666"; sw.style.borderRadius = "3px";
    li.appendChild(sw);
    const t = document.createElement("span");
    t.textContent = c.name || c.id;
    li.appendChild(t);
    ul.appendChild(li);
  });
});

// initial canvas state from server is handled in canvas.js via 'init'
