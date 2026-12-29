/**
 * App-to-user micro payouts (incense streak bonus).
 * Needs PI_NETWORK_API_KEY + PI_WALLET_SEED in Netlify env. Never commit either.
 * Staging uses Pi Testnet horizon / passphrase.
 */
import { getStore } from "@netlify/blobs";
import {
  Asset,
  Horizon,
  Keypair,
  Memo,
  Operation,
  TransactionBuilder
} from "stellar-sdk";

const PI_API = "https://api.minepi.com/v2";
const HORIZON = process.env.PI_HORIZON_URL || "https://api.testnet.minepi.com";
const PASSPHRASE = process.env.PI_NETWORK_PASSPHRASE || "Pi Testnet";
const INCENSE_AMOUNT = "0.01";
const INCENSE_MEMO = "Beat the Villain - incense bonus";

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

function paymentBody(raw) {
  if (!raw || typeof raw !== "object") return null;
  return raw.payment && typeof raw.payment === "object" ? raw.payment : raw;
}

export default async function handler(req) {
  if (req.method === "OPTIONS") return json(204, {});
  if (req.method !== "POST") return json(405, { ok: false, code: "METHOD" });

  const key = process.env.PI_NETWORK_API_KEY || "";
  const seed = process.env.PI_WALLET_SEED || "";
  if (!key) return json(500, { ok: false, code: "SERVER_MISCONFIGURED" });
  if (!seed || seed[0] !== "S" || seed.length !== 56) {
    return json(503, { ok: false, code: "PAYOUT_UNCONFIGURED" });
  }

  let input;
  try { input = await req.json(); } catch (e) { return json(400, { ok: false, code: "BAD_JSON" }); }
  const action = input && input.action;
  const accessToken = input && input.accessToken ? String(input.accessToken) : "";
  if (action !== "incense") return json(400, { ok: false, code: "BAD_ACTION" });

  const meRes = await piFetch("/me", { bearer: accessToken });
  const uid = meRes.body && meRes.body.uid ? String(meRes.body.uid) : "";
  if (!meRes.ok || !uid) return json(401, { ok: false, code: "AUTH" });

  const store = getStore("pi-payouts");
  const grantKey = "incense:" + uid;
  const prior = await store.get(grantKey, { type: "json", consistency: "strong" });
  if (prior && prior.granted) return json(200, { ok: true, already: true, amount: INCENSE_AMOUNT });

  let keypair;
  try { keypair = Keypair.fromSecret(seed); } catch (e) {
    return json(500, { ok: false, code: "BAD_SEED" });
  }

  const created = await piFetch("/payments", {
    key: key,
    method: "POST",
    body: {
      payment: {
        amount: Number(INCENSE_AMOUNT),
        memo: INCENSE_MEMO,
        metadata: { kind: "incense" },
        uid: uid
      }
    }
  });
  const payment = paymentBody(created.body);
  if (!created.ok || !payment || !payment.identifier || !payment.recipient) {
    return json(502, { ok: false, code: "CREATE_FAILED" });
  }

  const server = new Horizon.Server(HORIZON);
  const account = await server.loadAccount(keypair.publicKey());
  const fee = await server.fetchBaseFee();
  const tx = new TransactionBuilder(account, {
    fee: String(fee),
    networkPassphrase: PASSPHRASE
  })
    .addOperation(Operation.payment({
      destination: String(payment.recipient),
      asset: Asset.native(),
      amount: INCENSE_AMOUNT
    }))
    .addMemo(Memo.text(String(payment.identifier).slice(0, 28)))
    .setTimeout(180)
    .build();
  tx.sign(keypair);

  let submitted;
  try {
    submitted = await server.submitTransaction(tx);
  } catch (e) {
    return json(502, { ok: false, code: "SUBMIT_FAILED" });
  }
  const txid = submitted && (submitted.hash || submitted.id) ? String(submitted.hash || submitted.id) : "";
  if (!txid) return json(502, { ok: false, code: "NO_TXID" });

  const completed = await piFetch("/payments/" + payment.identifier + "/complete", {
    key: key,
    method: "POST",
    body: { txid: txid }
  });
  if (!completed.ok) return json(502, { ok: false, code: "COMPLETE_FAILED" });

  const written = await store.setJSON(grantKey, {
    granted: true,
    paymentId: payment.identifier,
    txid: txid,
    at: Date.now()
  }, { onlyIfNew: true });
  if (!written || !written.modified) {
    return json(200, { ok: true, already: true, amount: INCENSE_AMOUNT });
  }
  return json(200, { ok: true, amount: INCENSE_AMOUNT, txid: txid });
}
