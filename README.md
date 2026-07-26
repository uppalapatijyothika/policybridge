# PolicyBridge

A small proof of concept: paste a written healthcare payment policy, get back a
structured claims rule, then test sample claims against that rule and watch each
one get stamped APPROVED or FLAGGED.

## Setup

1. Install dependencies
   ```
   npm install
   ```
2. Copy the env template and paste in your key
   ```
   cp .env.example .env
   ```
   Open `.env` and set:
   ```
   NVIDIA_API_KEY=your_real_key_here
   ```
3. Start the server
   ```
   npm start
   ```
4. Open http://localhost:3000

## How it works

- `server.js` is the only backend file. It exposes two endpoints:
  - `POST /api/generate-rule` — sends your policy text to the model and streams
    back a plain-language rule (summary, conditions, action).
  - `POST /api/evaluate-claim` — sends the policy, the generated rule, and one
    claim's details to the model, and streams back a verdict plus reasoning.
- Both endpoints stream the model's reply token by token over Server-Sent
  Events, so the text appears live in the browser, the same way it prints in
  your terminal snippet.
- `public/` is a plain HTML/CSS/JS frontend — no build step, no framework.
- Nothing is persisted. Refreshing the page clears the ledger. That's
  intentional for a hackathon POC; swap in a database later if this goes
  further.

## Claim fields adapt to the policy

The claim form isn't one fixed set of fields. Each preset policy defines its
own relevant fields in `presetFieldSets` in `public/app.js`:

- **Modifier 25** — procedure code, modifier, place of service, diagnosis code
- **DRG documentation** — DRG code, principal diagnosis, secondary diagnosis
  (CC/MCC), and a present-on-admission dropdown
- **Place of service** — procedure code, place of service billed vs. the
  setting implied by the procedure

Before picking a preset, the form shows a general-purpose field set. Clicking
a preset chip swaps in that policy's tailored fields and highlights the
active chip. To add another policy type, add an entry to `presetPolicies`
and `presetFieldSets` — no HTML changes needed.

## Dark mode

A toggle in the header switches themes and remembers your choice
(`localStorage`, falls back to your OS preference on first visit). Every
color in `styles.css` is a CSS variable under `:root`, with dark overrides
under `:root[data-theme="dark"]` — the layout, fonts, and stamp motif stay
identical, only the palette shifts.

## Notes

- The model is set to `z-ai/glm-5.2` against NVIDIA's OpenAI-compatible
  endpoint, matching the snippet you gave me. Change `modelName` in
  `server.js` if you switch models.
- If `NVIDIA_API_KEY` is missing, the app still runs and tells you so in the
  rule panel instead of crashing.
