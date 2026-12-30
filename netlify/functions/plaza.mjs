/**
 * Lightweight plaza + invite registry (Netlify Blobs).
 * Posts are short text only. Pi login is preferred; guests may post and cheer.
 * Invite rewards still require a valid Pi access token (/me).
 */
import { getStore } from "@netlify/blobs";

const PI_API = "https://api.minepi.com/v2";
const MAX_POSTS = 40;
const MAX_TEXT = 40;
const BLOCK = /(https?:\/\/|www\.|脚本|操|妈逼|傻逼|色情|赌博)/i;

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status: status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store"
    }
  });
}

async function me(accessToken) {
  if (!accessToken || accessToken.length > 4096) return null;
  const res = await fetch(PI_API + "/me", {
    headers: { Authorization: "Bearer " + accessToken }
  });
  if (!res.ok) return null;
  const body = await res.json().catch(function () { return null; });
  if (!body || !body.uid) return null;
  return { uid: String(body.uid), username: body.username ? String(body.username) : "" };
}

function cleanText(raw) {
  let text = String(raw || "").replace(/\s+/g, " ").trim();
  if (text.length > MAX_TEXT) text = text.slice(0, MAX_TEXT);
  if (!text) return "";
  if (BLOCK.test(text)) return "";
  return text;
}

function guestUser(accessToken) {
  const match = String(accessToken || "").match(/^guest:([a-z0-9]{12,24})$/i);
  if (!match) return null;
  return { uid: "guest_" + match[1].toLowerCase(), username: "", guest: true };
}

function maskName(username, uid) {
  const id = String(uid || "");
  if (id.indexOf("guest_") === 0) return "游客" + id.slice(-2);
  const u = String(username || "").trim();
  if (u) return u.slice(0, 2) + "***";
  return "p" + id.slice(-4);
}

export default async function handler(req) {
  if (req.method === "OPTIONS") return json(204, {});
  const store = getStore("plaza");

  if (req.method === "GET") {
    const feed = (await store.get("feed", { type: "json" })) || { posts: [] };
    const posts = Array.isArray(feed.posts) ? feed.posts.slice(0, MAX_POSTS) : [];
    return json(200, { ok: true, posts: posts });
  }

  if (req.method !== "POST") return json(405, { ok: false, code: "METHOD" });

  let input;
  try { input = await req.json(); } catch (e) { return json(400, { ok: false, code: "BAD_JSON" }); }
  const action = input && input.action;
  const piUser = await me(input && input.accessToken);
  const user = piUser || guestUser(input && input.accessToken);
  if (!user) return json(401, { ok: false, code: "AUTH" });

  if (action === "register-invite" || action === "claim-invite" || action === "claim-reward") {
    if (!piUser) return json(401, { ok: false, code: "AUTH" });
  }

  if (action === "register-invite") {
    const code = String(input.code || "").toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(code)) return json(400, { ok: false, code: "BAD_CODE" });
    const existing = await store.get("invite:" + code, { type: "json" });
    if (existing && existing.uid && existing.uid !== user.uid) {
      return json(409, { ok: false, code: "CODE_TAKEN" });
    }
    await store.setJSON("invite:" + code, { uid: user.uid, username: user.username });
    return json(200, { ok: true });
  }

  if (action === "claim-invite") {
    const ref = String(input.ref || "").toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(ref)) return json(400, { ok: false, code: "BAD_CODE" });
    const inv = await store.get("invite:" + ref, { type: "json" });
    if (!inv || !inv.uid) return json(404, { ok: false, code: "NO_INVITE" });
    if (inv.uid === user.uid) return json(400, { ok: false, code: "SELF" });
    const claimKey = "claimed:" + user.uid;
    const prior = await store.get(claimKey, { type: "json" });
    if (prior && prior.ref) return json(200, { ok: true, already: true, rounds: 0 });
    const written = await store.setJSON(claimKey, { ref: ref, at: Date.now() }, { onlyIfNew: true });
    if (!written || !written.modified) return json(200, { ok: true, already: true, rounds: 0 });
    const rewardKey = "reward:" + inv.uid;
    const reward = (await store.get(rewardKey, { type: "json" })) || { pending: 0 };
    reward.pending = (reward.pending | 0) + 1;
    reward.lastFrom = user.uid;
    await store.setJSON(rewardKey, reward);
    return json(200, { ok: true, rounds: 1, referrer: inv.uid });
  }

  if (action === "claim-reward") {
    const rewardKey = "reward:" + user.uid;
    const reward = (await store.get(rewardKey, { type: "json" })) || { pending: 0 };
    const pending = reward.pending | 0;
    if (pending <= 0) return json(200, { ok: true, rounds: 0 });
    reward.pending = 0;
    await store.setJSON(rewardKey, reward);
    return json(200, { ok: true, rounds: pending });
  }

  if (action === "post") {
    const text = cleanText(input.text);
    if (!text) return json(400, { ok: false, code: "BAD_TEXT" });
    const day = new Date().toISOString().slice(0, 10);
    const gateKey = "postgate:" + user.uid + ":" + day;
    const gate = (await store.get(gateKey, { type: "json" })) || { n: 0 };
    if ((gate.n | 0) >= 5) return json(429, { ok: false, code: "RATE" });
    gate.n = (gate.n | 0) + 1;
    await store.setJSON(gateKey, gate);

    const feed = (await store.get("feed", { type: "json" })) || { posts: [] };
    const posts = Array.isArray(feed.posts) ? feed.posts.slice() : [];
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    posts.unshift({
      id: id,
      text: text,
      name: maskName(user.username, user.uid),
      uid: user.uid,
      cheers: 0,
      at: Date.now()
    });
    await store.setJSON("feed", { posts: posts.slice(0, MAX_POSTS) });
    return json(200, { ok: true, id: id });
  }

  if (action === "cheer") {
    const id = String(input.id || "");
    if (!id) return json(400, { ok: false, code: "BAD_ID" });
    const day = new Date().toISOString().slice(0, 10);
    const cheerKey = "cheer:" + user.uid + ":" + day + ":" + id;
    const existed = await store.get(cheerKey, { type: "json" });
    if (existed) return json(200, { ok: true, already: true });
    const written = await store.setJSON(cheerKey, { at: Date.now() }, { onlyIfNew: true });
    if (!written || !written.modified) return json(200, { ok: true, already: true });

    const feed = (await store.get("feed", { type: "json" })) || { posts: [] };
    const posts = Array.isArray(feed.posts) ? feed.posts.slice() : [];
    let found = null;
    for (let i = 0; i < posts.length; i++) {
      if (posts[i] && posts[i].id === id) {
        posts[i].cheers = (posts[i].cheers | 0) + 1;
        found = posts[i];
        break;
      }
    }
    if (!found) return json(404, { ok: false, code: "NOT_FOUND" });
    await store.setJSON("feed", { posts: posts });
    return json(200, { ok: true, cheers: found.cheers | 0 });
  }

  return json(400, { ok: false, code: "BAD_ACTION" });
}
