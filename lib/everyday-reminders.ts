import { loadState, setState, type Item } from "@/lib/everyday-state";
import { sendReminder } from "@/lib/everyday-push";

/* Every Day — reminders set from a chat message ("lembra-me às 18:00").
   A timer in the server process checks the shared state every 30 s, pushes the ones that are due
   to each person in `to`, and marks them `sent`; the phones see that on their next sync. */
const NAMES: Record<string, string> = { paulo: "Paulo", luna: "Luna" };
let started = false;

async function tick(): Promise<void> {
  const s = await loadState();
  const nowMs = Date.now();
  const due = s.reminders.filter((r) => !r.del && !r.sent && typeof r.at === "number" && (r.at as number) <= nowMs);
  if (!due.length) return;
  const done = new Map<string, Item>();
  for (const r of due) {
    // too old (server was down for more than a day): mark as missed instead of sending
    const late = nowMs - (r.at as number) > 24 * 3600_000;
    if (!late) {
      const by = String(r.by ?? "");
      const to = Array.isArray(r.to) ? (r.to as unknown[]).map(String).filter((u) => NAMES[u]) : [];
      for (const u of to) {
        const from = u === by ? "" : ` · d${by === "luna" ? "a" : "o"} ${NAMES[by] ?? ""}`;
        await sendReminder(u, `⏰ Lembrete${from}`, String(r.text ?? "").slice(0, 160));
      }
    }
    done.set(r.id, { ...r, sent: nowMs, missed: late || undefined, u: Math.max(nowMs, (r.u ?? 0) + 1) });
  }
  // re-read: a sync may have landed while we were sending
  const cur = await loadState();
  await setState({ ...cur, reminders: cur.reminders.map((r) => done.get(r.id) && !(r.sent) ? done.get(r.id)! : r) });
}

export function startReminders(): void {
  if (started) return;
  started = true;
  setInterval(() => { tick().catch((e) => console.error("[everyday] reminders", e)); }, 30_000);
  setTimeout(() => { tick().catch((e) => console.error("[everyday] reminders", e)); }, 5_000);
  console.log("[everyday] reminder timer on");
}
