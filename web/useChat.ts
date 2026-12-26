import { useCallback, useEffect, useRef, useState } from "react";
import { GAMES, KIND_WORDS, MISSIONS, TOPIC_QUESTIONS } from "../shared/protocol.ts";
import type { ClientEvent, FriendInfo, PlayState, Peer, Prefs, ServerEvent } from "../shared/protocol.ts";

export interface Msg { id: string; text: string; at: number; mine: boolean; pending?: boolean; failed?: string;
  system?: "question" | "warning" | "game"; correction?: string; reactions?: string[] }
export type Status = "idle" | "searching" | "chatting" | "ended";

export function useChat(enabled: boolean, onUnauthorized: () => void) {
  const [connected, setConnected] = useState(false);
  const [status, setStatus] = useState<Status>("idle");
  const [peer, setPeer] = useState<Peer | null>(null);
  const [shared, setShared] = useState<string[]>([]);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [typing, setTyping] = useState(false);
  const [peerAway, setPeerAway] = useState(false);
  const [online, setOnline] = useState<number>();
  const [notice, setNotice] = useState("");
  const [friends, setFriends] = useState<FriendInfo[]>([]);
  const [play, setPlay] = useState<PlayState | null>(null);
  const [friendAsk, setFriendAsk] = useState("");
  const [invite, setInvite] = useState<{ code: string; name: string } | null>(null);
  const [endsAt, setEndsAt] = useState<number>();
  const [timeUp, setTimeUp] = useState<number>();
  const [canRate, setCanRate] = useState(false);
  const [rated, setRated] = useState(false);
  const [kindIn, setKindIn] = useState("");      // a kind word received from a previous partner
  const [kindSent, setKindSent] = useState(false);
  const [reveal, setReveal] = useState<"none" | "pending" | "asked" | "declined" | "done">("none");
  const missionTimer = useRef<ReturnType<typeof setTimeout>>();
  const ws = useRef<WebSocket | null>(null);
  const prefs = useRef<Prefs | null>(null);
  const statusRef = useRef(status);
  statusRef.current = status;

  const send = useCallback((e: ClientEvent) => {
    if (ws.current?.readyState !== WebSocket.OPEN) return false;
    ws.current.send(JSON.stringify(e));
    return true;
  }, []);
  const patch = (match: (m: Msg) => boolean, change: Partial<Msg>) =>
    setMessages((all) => all.map((m) => (match(m) ? { ...m, ...change } : m)));

  useEffect(() => {
    if (!enabled) return;
    let stop = false, attempt = 0, retry: ReturnType<typeof setTimeout>, ping: ReturnType<typeof setInterval>;
    function open() {
      const socket = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`);
      ws.current = socket;
      let opened = false;
      socket.onopen = () => { opened = true; attempt = 0; setConnected(true); ping = setInterval(() => send({ type: "ping" }), 10000); };
      socket.onclose = async (ev) => {
        clearInterval(ping);
        setConnected(false);
        if (stop) return;
        if (ev.code === 4000) return setNotice("This chat was opened in another tab.");
        if (ev.code === 4003) { setStatus("ended"); return setNotice("Your session has been suspended."); }
        if (!opened) {
          const d = await fetch("/api/session").then((r) => r.json()).catch(() => null);
          if (d && !d.session) return onUnauthorized();
        }
        retry = setTimeout(open, Math.min(1000 * 2 ** attempt++, 10000));
      };
      socket.onmessage = (ev) => {
        const e = JSON.parse(ev.data) as ServerEvent;
        switch (e.type) {
          case "ready":
            setOnline(e.online); send({ type: "friends" });
            if (e.inRoom) { setStatus("chatting"); if (e.peer) setPeer(e.peer); }
            else if (statusRef.current === "searching" && prefs.current) send({ type: "find", prefs: prefs.current });
            else if (statusRef.current === "chatting") { setStatus("ended"); setNotice("The conversation ended while you were offline."); }
            break;
          case "online": setOnline(e.online); break;
          case "searching": setStatus("searching"); setMessages([]); setPeer(null); setNotice(""); setTyping(false); setPeerAway(false); break;
          case "matched": setPlay(null); setFriendAsk(""); setEndsAt(e.endsAt); setTimeUp(undefined); setCanRate(false); setRated(false); setInvite(null); setStatus("chatting"); setKindSent(false); setReveal("none"); clearTimeout(missionTimer.current); if (e.mission !== undefined) missionTimer.current = setTimeout(() => setMessages((all) => [...all, { id: `m${all.length}-${Date.now()}`, at: Date.now(), mine: false, system: "game", text: `🎯 Mission: ${MISSIONS[e.mission!]}` }]), 40000); setMessages(e.opener && TOPIC_QUESTIONS[e.opener.topic]?.[e.opener.index] ? [{ id: "opener", at: Date.now(), mine: false, system: "question", text: TOPIC_QUESTIONS[e.opener.topic][e.opener.index] }] : []); setPeer(e.peer); setShared(e.shared); setNotice(""); setTyping(false); setPeerAway(false); break;
          case "message":
            setTyping(false);
            setMessages((all) => e.mine && all.some((m) => m.id === e.clientId)
              ? all.map((m) => (m.id === e.clientId ? { id: e.id, text: e.text, at: e.at, mine: true } : m))
              : [...all, { id: e.id, text: e.text, at: e.at, mine: e.mine }]);
            break;
          case "safety_note":
            setMessages((all) => [...all, { id: `n${all.length}-${Date.now()}`, at: Date.now(), mine: false, system: "warning",
              text: "Be careful: never send money to someone you meet here." }]);
            break;
          case "icebreaker":
            setMessages((all) => [...all, { id: `q${all.length}-${Date.now()}`, at: Date.now(), mine: false, system: "question", text: TOPIC_QUESTIONS[e.topic]?.[e.index] ?? "" }]);
            break;
          case "mission":
            setMessages((all) => [...all, { id: `m${all.length}-${Date.now()}`, at: Date.now(), mine: false, system: "game", text: `🎯 Mission: ${MISSIONS[e.index] ?? ""}` }]); break;
          case "kind": setKindIn(KIND_WORDS[e.index] ?? ""); break;
          case "kind_sent": setKindSent(true); break;
          case "reveal_pending": setReveal("pending"); break;
          case "reveal_asked": setReveal("asked"); break;
          case "reveal_declined": setReveal("declined"); break;
          case "revealed": {
            setReveal("done");
            const country = e.country ? new Intl.DisplayNames(["en"], { type: "region" }).of(e.country) : "";
            setMessages((all) => [...all, { id: `r${all.length}-${Date.now()}`, at: Date.now(), mine: false, system: "game",
              text: `🎭 Revealed. Country: ${country || "not shared"}. Interests: ${e.topics.length ? e.topics.join(", ") : "not shared"}.` }]);
            break;
          }
          case "correction": patch((m) => m.id === e.messageId, { correction: e.text }); break;
          case "typing": setTyping(e.active); break;
          case "reaction": patch((m) => m.id === e.messageId, {}); setMessages((all) => all.map((m) => (m.id === e.messageId ? { ...m, reactions: [...(m.reactions ?? []), e.emoji].slice(-6) } : m))); break;
          case "game": {
            const list = GAMES[e.kind] as readonly string[];
            setMessages((all) => [...all, { id: `g${all.length}-${Date.now()}`, at: Date.now(), mine: false, system: "game", text: list[e.index] ?? "" }]);
            break;
          }
          case "friends": setFriends(e.list); break;
          case "play": setPlay(e.state); break;
          case "friend_request": setFriendAsk(e.name); break;
          case "friend_pending": setNotice("Waiting for the other person to also tap Add friend."); break;
          case "friend_saved": setFriendAsk(""); setNotice(`You and ${e.name} are now friends. Either of you can remove the friendship at any time.`); break;
          case "friend_declined": setNotice("They declined."); break;
          case "friend_unavailable": setNotice("That friend isn't available right now."); break;
          case "friend_invited": setInvite({ code: e.code, name: e.name }); break;
          case "time_up": setTimeUp(e.until); break;
          case "extended": setTimeUp(undefined); setEndsAt(undefined); setNotice("You both chose to keep chatting."); break;
          case "rated": setRated(true); break;
          case "peer_connection": setPeerAway(!e.connected); break;
          case "report_received": setNotice("Report sent. You won't be matched with this person again."); break;
          case "ended":
            clearTimeout(missionTimer.current);
            setStatus(e.reason === "you" && statusRef.current === "searching" ? "idle" : "ended");
            setTyping(false); setPeerAway(false); setPlay(null); setFriendAsk(""); setTimeUp(undefined); setEndsAt(undefined); setCanRate(e.reason !== "reported" && e.reason !== "moderation");
            if (e.reason !== "reported") setNotice({ you: "You ended the chat.", partner: "The stranger left the chat.",
              disconnected: "The stranger disconnected.", blocked: "Blocked. You won't be matched with them again.",
              moderation: "This chat was closed by moderation.", timeout: "Time is up. The chat has ended." }[e.reason]);
            break;
          case "error":
            if (e.clientId) patch((m) => m.id === e.clientId, { pending: false, failed: e.message });
            else setNotice(e.message);
        }
      };
    }
    open();
    return () => { stop = true; clearTimeout(retry); clearInterval(ping); ws.current?.close(); };
  }, [enabled]);

  return {
    connected, status, peer, shared, messages, typing, peerAway, online, notice, friends, invite, play, friendAsk, clearFriendAsk() { setFriendAsk(""); }, endsAt, timeUp, canRate, rated, kindIn, kindSent, reveal, clearKind() { setKindIn(""); },
    clearInvite() { setInvite(null); },
    find(p: Prefs) { prefs.current = p; setStatus("searching"); send({ type: "find", prefs: p }); },
    leave() { send({ type: "leave" }); },
    say(text: string) {
      const clientId = Math.random().toString(36).slice(2);
      if (!send({ type: "message", text, clientId })) return false;
      setMessages((all) => [...all, { id: clientId, text, at: Date.now(), mine: true, pending: true }]);
      return true;
    },
    send,
  };
}
