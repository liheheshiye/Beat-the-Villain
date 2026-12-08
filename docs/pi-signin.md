# Pi sign-in

The page loads `https://sdk.minepi.com/pi-sdk.js`. On startup `js/pi.js` calls `Pi.init({ version: '2.0', sandbox: true })` when `window.Pi` exists. If the script did not load, startup continues and the ritual still runs.

`piLogin()` calls `Pi.authenticate(['username', 'payments'], onIncompletePaymentFound)` from Pi Browser or the Pi Sandbox. The home button then shows the Pi username. `getPiUser()` returns `{ uid, username }` for that page session. `piLogout()` clears it. The access token is kept in memory only so a later backend can receive it. It is not written to localStorage, not rendered, and not treated as proof of identity.

Photos stay in the browser. Sign-in does not upload them.

## Register the app

1. Install Pi Browser and sign in.
2. Open the Developer Portal from Pi Browser: `develop.pinet.com` (or the Develop icon, or `pi://develop.pinet.com`).
3. Tap **New App**. The name you enter becomes part of the app URL. Use letters, numbers, and spaces.
4. Fill in the description. Pick the network (Mainnet or Testnet) deliberately: the portal does not let you change it later.
5. On the app dashboard, set the **development URL** to the address that serves this static site. For a local check that is the machine running `python3 -m http.server 8080`, use the URL the portal accepts for that server (often `http://localhost:8080` when the sandbox iframe runs on the same computer). Do not put an API key, App ID, or secret in this repository.
6. Open the app checklist. The sandbox link is under **Run Development App in the Sandbox**.

The Server API Key on that dashboard is for a backend only. Leave it on the server. This static app does not contain one, and it must not.

## Sandbox smoke test

1. Serve the site: `python3 -m http.server 8080`.
2. Open the sandbox URL from the checklist (it is on `https://sandbox.minepi.com`). The sandbox shows an authorization code.
3. In the Pi app, open **Pi Utilities**, tap **Authorize Sandbox**, and enter the code.
4. When this game loads inside the sandbox, tap **Pi Login** and approve the `username` and `payments` scopes.
5. The button should change to your Pi username. Tap it again to log out.

The current SDK turns sandbox messaging on when the page is embedded by `sandbox.minepi.com`. This app still passes `sandbox: true` to `Pi.init`.

## Desktop browser

Open `http://localhost:8080` in a normal browser and tap **Pi Login**. The dialog tells you to open the page in Pi Browser or the Pi Sandbox. The ritual (street, stall, photo, hits, blocks) still runs. No username is stored.

`node tools/pi-login-test.cjs http://localhost:8080/` checks that dialog, a missing-SDK load, and a scripted sign-in that never calls `Pi.createPayment`.

## What still needs a backend

Do not trust `uid` / `username` from the page. Send the access token to your own backend and verify it with the Platform API:

- Base URL: `https://api.minepi.com/v2`
- `GET /me` with `Authorization: Bearer <access token>`

That call confirms the token and the user. A tampered client can lie about the username; `/me` cannot.

Payments are not implemented here. `piPayment()` returns `{ ok: false, code: 'BACKEND_REQUIRED' }` and does not call `Pi.createPayment`, so the wallet is not asked to pay and no rounds are added. When you add a backend, keep the Server API Key there and:

- create the user-to-app payment with `Pi.createPayment` only after the server is ready to approve it
- `POST /payments/{payment_id}/approve` with `Authorization: Key <Server API Key>`
- `POST /payments/{payment_id}/complete` with the same key and the blockchain `txid`
- grant rounds only after that complete call succeeds

`onIncompletePaymentFound` only records that an unfinished payment exists and tells the player. It does not approve, complete, or add rounds. An unfinished payment has to be completed by the backend before a new one can start.
