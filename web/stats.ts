// Streaks and badges live only in this browser (localStorage). Nothing is sent to the server.
const KEY = "sc_stats";
export interface Stats { streak: number; last: string; chats: number }
const today = () => new Date().toLocaleDateString("en-CA");
function load(): Stats { try { return { streak: 0, last: "", chats: 0, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") }; } catch { return { streak: 0, last: "", chats: 0 }; } }
function save(s: Stats) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage blocked: fine */ } return s; }
export function touchVisit(): Stats {
  const s = load(), t = today();
  if (s.last === t) return s;
  const y = new Date(Date.now() - 86400000).toLocaleDateString("en-CA");
  return save({ ...s, streak: s.last === y ? s.streak + 1 : 1, last: t });
}
export const addChat = (): Stats => save({ ...load(), chats: load().chats + 1 });
export function badges(s: Stats): string[] {
  const b: string[] = [];
  if (s.chats >= 1) b.push("🎉 First chat");
  if (s.chats >= 10) b.push("💬 10 chats");
  if (s.chats >= 50) b.push("🏆 50 chats");
  if (s.streak >= 3) b.push("🔥 3-day streak");
  if (s.streak >= 7) b.push("🌟 7-day streak");
  return b;
}
