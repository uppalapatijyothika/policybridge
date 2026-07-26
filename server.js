import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import OpenAI from 'openai';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const port = process.env.PORT || 3000;

const modelClient = new OpenAI({
  apiKey: process.env.NVIDIA_API_KEY || 'not-set',
  baseURL: 'https://integrate.api.nvidia.com/v1',
});

const modelName = 'z-ai/glm-5.2';

app.use(express.json());
app.use(express.static(path.join(currentDir, 'public')));

function openStream(res) {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();
}

function sendChunk(res, text) {
  res.write(`data: ${JSON.stringify({ text })}\n\n`);
}

function closeStream(res) {
  res.write('data: [DONE]\n\n');
  res.end();
}

async function askModel(res, systemPrompt, userPrompt) {
  if (!process.env.NVIDIA_API_KEY) {
    sendChunk(res, 'Missing NVIDIA_API_KEY. Add it to your .env file and restart the server.');
    closeStream(res);
    return;
  }

  openStream(res);

  try {
    const completion = await modelClient.chat.completions.create({
      model: modelName,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 1,
      top_p: 1,
      max_tokens: 16384,
      seed: 42,
      stream: true,
    });

    for await (const chunk of completion) {
      const piece = chunk.choices[0]?.delta?.content || '';
      if (piece) sendChunk(res, piece);
    }
  } catch (error) {
    if (error.status === 401) {
      sendChunk(
        res,
        `\n\n[401: NVIDIA rejected this API key. Check server startup logs for the masked key it loaded, confirm .env sits next to server.js, restart the server after editing .env, and confirm the key has been granted access to z-ai/glm-5.2 on build.nvidia.com.]`
      );
    } else {
      sendChunk(res, `\n\n[The model call failed: ${error.message}]`);
    }
  }

  closeStream(res);
}

function describeKeyForLogs(key) {
  if (!key) return 'not set';
  if (key.length < 10) return 'set, but suspiciously short — check for a copy/paste mistake';
  return `${key.slice(0, 6)}...${key.slice(-4)} (length ${key.length})`;
}

const ruleWritingInstructions = `You are a payment integrity analyst who turns written healthcare billing and payment policy into a clear, testable claims rule.

Given a policy statement, respond with plain text in exactly this shape:

SUMMARY
One or two sentences describing what the policy governs, in plain language.

CONDITIONS
A short bullet list of the concrete, checkable conditions that trigger the rule (codes, modifiers, place of service, documentation, timing, etc).

ACTION
State plainly what happens when the conditions are met: "Flag for review" or "Deny" or "Approve", and why.

Keep the whole response under 180 words. Do not add headers other than the three above. Do not use markdown code fences.`;

const claimAdjudicationInstructions = `You are a claims adjudicator applying one specific payment rule to one claim.

You will receive the rule and the claim details. Reply in plain text in exactly this shape:

VERDICT: APPROVED or VERDICT: FLAGGED

Then, on the next lines, give a short two or three sentence explanation of why, referencing the specific claim fields that led to your decision. Keep the whole reply under 90 words. Do not use markdown code fences.`;

app.post('/api/generate-rule', async (req, res) => {
  const policyText = (req.body.policyText || '').trim();
  if (!policyText) {
    res.status(400).json({ error: 'policyText is required' });
    return;
  }
  await askModel(res, ruleWritingInstructions, policyText);
});

app.post('/api/evaluate-claim', async (req, res) => {
  const { policyText, ruleText, claim } = req.body;
  if (!policyText || !ruleText || !claim) {
    res.status(400).json({ error: 'policyText, ruleText and claim are required' });
    return;
  }

  const claimSummary = Object.entries(claim)
    .filter(([, value]) => String(value || '').trim().length > 0)
    .map(([field, value]) => `${field}: ${value}`)
    .join('\n');

  const userPrompt = `POLICY\n${policyText}\n\nRULE\n${ruleText}\n\nCLAIM\n${claimSummary}`;

  await askModel(res, claimAdjudicationInstructions, userPrompt);
});

app.listen(port, () => {
  console.log(`PolicyBridge running at http://localhost:${port}`);
  console.log(`NVIDIA_API_KEY loaded: ${describeKeyForLogs(process.env.NVIDIA_API_KEY)}`);
});
