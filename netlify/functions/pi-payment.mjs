/**
 * Approve and complete a user-to-app Pi payment, then grant 3 rounds once.
 * Set PI_NETWORK_API_KEY in the Netlify UI. Never commit that key.
 */
import { getStore } from "@netlify/blobs";

const PI_API = "https://api.minepi.com/v2";
const MEMO = "Beat the Villain - 3 rounds";
const PRICE = 1;
const ROUNDS = 3;

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status: status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store"
    }
  });
}

async function piFetch(path, { key, bearer, method, body }) {
  const headers = { "Content-Type": "application/json" };
  if (key) headers.Authorization = "Key " + key;
  if (bearer) headers.Authorization = "Bearer " + bearer;
  const res = await fetch(PI_API + path, {
    method: method || "GET",
    headers: headers,
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let parsed = null;
  if (text) {
    try { parsed = JSON.parse(text); } catch (e) { parsed = null; }
  }
  return { ok: res.ok, status: res.status, body: parsed };
}

function paymentRecord(body) {
  if (!body || typeof body !== "object") return null;
  return body.payment && typeof body.payment === "object" ? body.payment : body;
}

function statusOf(payment) {
  return (payment && payment.status) || {};
}

/** Returns an error code, or "" when this payment may be granted. */
export function paymentProblem(payment, uid) {
  if (!payment || typeof payment !== "object") return "BAD_PAYMENT";
  if (String(payment.user_uid || "") !== String(uid || "")) return "UID_MISMATCH";
  if (String(payment.memo || "") !== MEMO) return "MEMO_MISMATCH";
  const amount = Number(payment.amount);
  if (!Number.isFinite(amount) || Math.abs(amount - PRICE) > 1e-6) return "AMOUNT_MISMATCH";
  if (payment.direction && payment.direction !== "user_to_app") return "DIRECTION";
  const status = statusOf(payment);
  if (status.cancelled || status.user_cancelled) return "CANCELLED";
  return "";
}

export default async function handler(req) {
  if (req.method === "OPTIONS") return json(204, {});
  if (req.method !== "POST") return json(405, { ok: false, code: "METHOD" });

  const key = process.env.PI_NETWORK_API_KEY || "";
  if (!key) return json(500, { ok: false, code: "SERVER_MISCONFIGURED" });

  let input;
  try { input = await req.json(); } catch (e) { return json(400, { ok: false, code: "BAD_JSON" }); }

  const action = input && input.action;
  const paymentId = input && input.paymentId ? String(input.paymentId) : "";
  const accessToken = input && input.accessToken ? String(input.accessToken) : "";
  const txid = input && input.txid ? String(input.txid) : "";
  if (action !== "approve" && action !== "complete") return json(400, { ok: false, code: "BAD_ACTION" });
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(paymentId)) return json(400, { ok: false, code: "BAD_PAYMENT" });
  if (!accessToken || accessToken.length > 4096) return json(401, { ok: false, code: "AUTH" });

  const meRes = await piFetch("/me", { bearer: accessToken });
  const uid = meRes.body && meRes.body.uid ? String(meRes.body.uid) : "";
  if (!meRes.ok || !uid) return json(401, { ok: false, code: "AUTH" });

  const loaded = await piFetch("/payments/" + paymentId, { key: key });
  const payment = paymentRecord(loaded.body);
  if (!loaded.ok || !payment) return json(502, { ok: false, code: "PI_PAYMENT_LOOKUP" });
  const problem = paymentProblem(payment, uid);
  if (problem) return json(400, { ok: false, code: problem });

  const store = getStore("pi-payments");
  const grantKey = "grant:" + paymentId;
  const prior = await store.get(grantKey, { type: "json", consistency: "strong" });
  if (prior && prior.granted) return json(200, { ok: true, rounds: 0, already: true });

  if (action === "approve") {
    if (!statusOf(payment).developer_approved) {
      const approved = await piFetch("/payments/" + paymentId + "/approve", { key: key, method: "POST" });
      if (!approved.ok) return json(502, { ok: false, code: "APPROVE_FAILED" });
    }
    return json(200, { ok: true });
  }

  if (!/^[A-Za-z0-9]{8,128}$/.test(txid)) return json(400, { ok: false, code: "BAD_TXID" });

  if (!statusOf(payment).developer_approved) {
    const approved = await piFetch("/payments/" + paymentId + "/approve", { key: key, method: "POST" });
    if (!approved.ok) return json(502, { ok: false, code: "APPROVE_FAILED" });
  }

  if (!statusOf(payment).developer_completed) {
    const completed = await piFetch("/payments/" + paymentId + "/complete", {
      key: key,
      method: "POST",
      body: { txid: txid }
    });
    if (!completed.ok) {
      const again = await piFetch("/payments/" + paymentId, { key: key });
      const fresh = paymentRecord(again.body);
      if (!again.ok || !fresh || !statusOf(fresh).developer_completed) {
        return json(502, { ok: false, code: "COMPLETE_FAILED" });
      }
      const againProblem = paymentProblem(fresh, uid);
      if (againProblem) return json(400, { ok: false, code: againProblem });
    }
  }

  const written = await store.setJSON(grantKey, { uid: uid, granted: true, txid: txid }, { onlyIfNew: true });
  if (!written || !written.modified) return json(200, { ok: true, rounds: 0, already: true });
  return json(200, { ok: true, rounds: ROUNDS });
}
