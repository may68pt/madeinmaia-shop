/* Maker Animate — "Cena a dois": rooms for two phones, each driving its own character.
   GET  /maker/api/room?room=ABCD&peer=<id>&name=<name>  → Server-Sent Events:
          "peers"  [{id,name}] in join order (first = left side of the scene)
          "signal" {from,data}  WebRTC offer/answer/ICE from the other phone
          "relay"  {from,data}  pose/character/reaction messages when WebRTC can't connect
   POST /maker/api/room  {room, peer, type: "signal" | "relay", data} → delivered to the other phone.
   Everything lives in memory (single instance). Poses and voices normally travel phone-to-phone
   over WebRTC; this route only introduces the two phones and relays as a fallback. */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Peer = { id: string; name: string; joined: number; send: (ev: string, data: unknown) => void; close: () => void };
type Room = Map<string, Peer>;

const G = globalThis as unknown as { __mimRooms?: Map<string, Room> };
const rooms: Map<string, Room> = G.__mimRooms ?? (G.__mimRooms = new Map());

const ROOM_RE = /^[A-Z0-9]{4,8}$/;
const PEER_RE = /^[a-z0-9]{6,24}$/;
const MAX_ROOMS = 200;
const MAX_PEERS = 2;
const MAX_BODY = 64_000;
const noStore = { "Cache-Control": "no-store" };

function roster(room: Room) {
  return [...room.values()].sort((a, b) => a.joined - b.joined).map((p) => ({ id: p.id, name: p.name }));
}
function broadcast(room: Room) {
  const list = roster(room);
  for (const p of room.values()) p.send("peers", list);
}

export async function GET(request: Request) {
  const u = new URL(request.url);
  const code = (u.searchParams.get("room") ?? "").toUpperCase();
  const id = u.searchParams.get("peer") ?? "";
  const name = (u.searchParams.get("name") ?? "").replace(/[\u0000-\u001f]/g, "").slice(0, 24);
  if (!ROOM_RE.test(code) || !PEER_RE.test(id)) return new Response("pedido inválido", { status: 400, headers: noStore });

  let room = rooms.get(code);
  if (!room) {
    if (rooms.size >= MAX_ROOMS) return new Response("servidor cheio", { status: 503, headers: noStore });
    room = new Map();
    rooms.set(code, room);
  }
  const previous = room.get(id);
  const joined = previous?.joined ?? Date.now();
  if (previous) previous.close(); // the same phone reconnecting replaces its old stream
  if (room.size >= MAX_PEERS) return new Response("sala cheia", { status: 409, headers: noStore });

  const r = room;
  const enc = new TextEncoder();
  let ping: ReturnType<typeof setInterval> | undefined;
  let closed = false;
  let cleanup = () => {};

  const stream = new ReadableStream<Uint8Array>({
    start(ctrl) {
      const write = (s: string) => {
        if (closed) return;
        try { ctrl.enqueue(enc.encode(s)); } catch { cleanup(); }
      };
      const peer: Peer = {
        id, name, joined,
        send: (ev, data) => write(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`),
        close: () => cleanup(),
      };
      cleanup = () => {
        if (closed) return;
        closed = true;
        if (ping) clearInterval(ping);
        if (r.get(id) === peer) {
          r.delete(id);
          if (r.size === 0) { if (rooms.get(code) === r) rooms.delete(code); }
          else broadcast(r);
        }
        try { ctrl.close(); } catch { /* already closed */ }
      };
      r.set(id, peer);
      write("retry: 2000\n\n");
      broadcast(r);
      ping = setInterval(() => write(": ping\n\n"), 15_000);
      request.signal.addEventListener("abort", () => cleanup());
    },
    cancel() { cleanup(); },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

export async function POST(request: Request) {
  const text = await request.text();
  if (text.length > MAX_BODY) return Response.json({ error: "grande demais" }, { status: 413, headers: noStore });
  let body: { room?: unknown; peer?: unknown; type?: unknown; data?: unknown };
  try { body = JSON.parse(text); } catch { return Response.json({ error: "json inválido" }, { status: 400, headers: noStore }); }
  const code = String(body.room ?? "").toUpperCase();
  const id = String(body.peer ?? "");
  const type = String(body.type ?? "");
  if (!ROOM_RE.test(code) || !PEER_RE.test(id) || (type !== "signal" && type !== "relay")) {
    return Response.json({ error: "pedido inválido" }, { status: 400, headers: noStore });
  }
  const room = rooms.get(code);
  if (!room || !room.has(id)) return Response.json({ error: "não estás nesta sala" }, { status: 404, headers: noStore });
  for (const p of room.values()) if (p.id !== id) p.send(type, { from: id, data: body.data });
  return Response.json({ ok: true }, { headers: noStore });
}
