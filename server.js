const WebSocket = require("ws");

const PORT = process.env.PORT || 8080;
const wss = new WebSocket.Server({ port: PORT });
const rooms = new Map();

wss.on("connection", (ws) => {
    ws.on("message", (raw) => {
        let msg;
        try {
            msg = JSON.parse(raw);
        } catch {
            return;
        }

        if (msg.type === "join_room" && msg.room) {
            const code = String(msg.room).trim().toUpperCase();
            const isCreate = Boolean(msg.create);
            let room = rooms.get(code);

            if (!room) {
                if (!isCreate) {
                    ws.send(JSON.stringify({
                        type: "room_not_found",
                        message: `Nessuna stanza "${code}" trovata.`
                    }));
                    return;
                }
                room = [];
                rooms.set(code, room);
            }

            if (room.length >= 2) {
                ws.send(JSON.stringify({
                    type: "error",
                    message: "Stanza piena (max 2 giocatori)."
                }));
                return;
            }

            const role = room.length === 0 ? "p1" : "p2";
            ws.roomCode = code;
            ws.role = role;
            room.push(ws);

            const ready = room.length === 2;
            ws.send(JSON.stringify({ type: "room_joined", room: code, role, ready }));

            if (ready) {
                room.forEach((client) => {
                    if (client.readyState === WebSocket.OPEN) {
                        client.send(JSON.stringify({ type: "room_ready", room: code }));
                    }
                });
            }
            return;
        }

        if (msg.type === "player_state" && ws.roomCode) {
            const room = rooms.get(ws.roomCode) || [];
            room.forEach((client) => {
                if (client !== ws && client.readyState === WebSocket.OPEN) {
                    client.send(JSON.stringify({
                        type: "opponent_state",
                        fromRole: ws.role,
                        state: msg.state
                    }));
                }
            });
        }
    });

    ws.on("close", () => {
        if (!ws.roomCode) return;
        const room = rooms.get(ws.roomCode);
        if (!room) return;
        const idx = room.indexOf(ws);
        if (idx !== -1) room.splice(idx, 1);

        room.forEach((client) => {
            if (client.readyState === WebSocket.OPEN) {
                client.send(JSON.stringify({ type: "opponent_left" }));
            }
        });

        if (room.length === 0) {
            rooms.delete(ws.roomCode);
        }
    });
});

console.log(`WebSocket server in ascolto su porta ${PORT}`);
