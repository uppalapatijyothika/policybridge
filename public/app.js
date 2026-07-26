const policyInput = document.getElementById('policyInput');
const generateButton = document.getElementById('generateButton');
const ruleOutput = document.getElementById('ruleOutput');
const ruleStatus = document.getElementById('ruleStatus');
const claimForm = document.getElementById('claimForm');
const claimFieldsContainer = document.getElementById('claimFieldsContainer');
const fieldHint = document.getElementById('fieldHint');
const runClaimButton = document.getElementById('runClaimButton');
const ledger = document.getElementById('ledger');
const ledgerHint = document.getElementById('ledgerHint');
const presetRow = document.getElementById('presetRow');
const themeToggle = document.getElementById('themeToggle');

let currentRuleText = '';

const presetPolicies = {
  modifier25:
    'Modifier 25 is not separately payable when appended to an evaluation and management service unless the medical record documents a significant, separately identifiable service beyond the usual pre- and post-procedure work associated with the same-day procedure. Claims billing modifier 25 without supporting documentation of a distinct problem or complaint should be flagged for review.',
  drg:
    'Inpatient claims grouped to a DRG with a major complication or comorbidity require documentation in the medical record that independently supports the complicating diagnosis, including relevant clinical indicators, treatment, and monitoring. Claims where the secondary diagnosis is coded but not clinically substantiated in the chart should be flagged for DRG downgrade review.',
  pos:
    'Facility-based place of service codes (21, 22, 23) may not be billed on the same claim as a professional service that includes a non-facility practice expense component. Claims where the place of service on the claim contradicts the setting implied by the procedure code should be flagged for place-of-service mismatch review.',
};

const generalFields = [
  { name: 'claimId', label: 'Claim ID', placeholder: 'CLM-1042' },
  { name: 'procedureCode', label: 'Procedure code', placeholder: '99213' },
  { name: 'diagnosisCode', label: 'Diagnosis code', placeholder: 'J06.9' },
  { name: 'billedAmount', label: 'Billed amount', placeholder: '$185.00' },
  { name: 'notes', label: 'Documentation notes', placeholder: 'brief note on what the chart supports', span: true },
];

const presetFieldSets = {
  modifier25: {
    label: 'modifier 25',
    fields: [
      { name: 'claimId', label: 'Claim ID', placeholder: 'CLM-1042' },
      { name: 'procedureCode', label: 'Procedure code', placeholder: '99213' },
      { name: 'modifier', label: 'Modifier', placeholder: '25' },
      { name: 'placeOfService', label: 'Place of service', placeholder: '11 - office' },
      { name: 'diagnosisCode', label: 'Diagnosis code', placeholder: 'J06.9' },
      { name: 'billedAmount', label: 'Billed amount', placeholder: '$185.00' },
      { name: 'notes', label: 'Documentation notes', placeholder: 'brief note on what the chart supports', span: true },
    ],
  },
  drg: {
    label: 'DRG documentation',
    fields: [
      { name: 'claimId', label: 'Claim ID', placeholder: 'CLM-2210' },
      { name: 'drgCode', label: 'DRG code', placeholder: '871' },
      { name: 'principalDiagnosis', label: 'Principal diagnosis', placeholder: 'A41.9' },
      { name: 'secondaryDiagnosis', label: 'Secondary diagnosis (CC/MCC)', placeholder: 'N17.9' },
      {
        name: 'presentOnAdmission', label: 'Present on admission', type: 'select',
        options: ['Yes', 'No', 'Unknown'],
      },
      { name: 'billedAmount', label: 'Billed amount', placeholder: '$18,400.00' },
      {
        name: 'notes', label: 'Documentation notes',
        placeholder: 'what the chart supports for the secondary diagnosis', span: true,
      },
    ],
  },
  pos: {
    label: 'place of service',
    fields: [
      { name: 'claimId', label: 'Claim ID', placeholder: 'CLM-3087' },
      { name: 'procedureCode', label: 'Procedure code', placeholder: '27447' },
      { name: 'placeOfServiceBilled', label: 'Place of service billed', placeholder: '11 - office' },
      { name: 'placeOfServiceExpected', label: 'Setting implied by procedure', placeholder: '22 - outpatient hospital' },
      { name: 'billedAmount', label: 'Billed amount', placeholder: '$1,250.00' },
      { name: 'notes', label: 'Documentation notes', placeholder: 'where the procedure actually took place', span: true },
    ],
  },
};

function renderClaimFields(fields) {
  claimFieldsContainer.innerHTML = '';

  fields.forEach((field) => {
    const label = document.createElement('label');
    if (field.span) label.classList.add('field-span-2');

    const labelText = document.createTextNode(field.label);
    label.appendChild(labelText);

    let input;
    if (field.type === 'select') {
      input = document.createElement('select');
      input.name = field.name;
      const blank = document.createElement('option');
      blank.value = '';
      blank.textContent = 'unspecified';
      input.appendChild(blank);
      field.options.forEach((optionValue) => {
        const option = document.createElement('option');
        option.value = optionValue;
        option.textContent = optionValue;
        input.appendChild(option);
      });
    } else {
      input = document.createElement('input');
      input.type = 'text';
      input.name = field.name;
      input.placeholder = field.placeholder || '';
    }

    label.appendChild(input);
    claimFieldsContainer.appendChild(label);
  });
}

renderClaimFields(generalFields);

presetRow.addEventListener('click', (event) => {
  const button = event.target.closest('.preset-chip');
  if (!button) return;

  const presetKey = button.dataset.preset;
  const config = presetFieldSets[presetKey];

  policyInput.value = presetPolicies[presetKey];
  policyInput.focus();
  renderClaimFields(config.fields);
  fieldHint.textContent = `fields tailored to: ${config.label}`;

  presetRow.querySelectorAll('.preset-chip').forEach((chip) => chip.classList.remove('active'));
  button.classList.add('active');
});

themeToggle.addEventListener('click', () => {
  const current = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  const next = current === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  themeToggle.setAttribute('aria-label', next === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
  try {
    localStorage.setItem('policybridge-theme', next);
  } catch (e) {
    // storage unavailable, theme just won't persist across reloads
  }
});

(function initThemeLabel() {
  const current = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  themeToggle.setAttribute('aria-label', current === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
})();

async function streamFromServer(url, requestBody, onPiece) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(requestBody),
  });

  if (!response.ok || !response.body) {
    onPiece(`Request failed: ${response.status} ${response.statusText}`);
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const events = buffer.split('\n\n');
    buffer = events.pop();

    for (const rawEvent of events) {
      const line = rawEvent.replace(/^data: /, '').trim();
      if (!line || line === '[DONE]') continue;
      try {
        const parsed = JSON.parse(line);
        onPiece(parsed.text);
      } catch {
        // ignore partial or malformed lines
      }
    }
  }
}

async function generateRule() {
  const policyText = policyInput.value.trim();
  if (!policyText) {
    policyInput.focus();
    return;
  }

  generateButton.disabled = true;
  ruleStatus.textContent = 'thinking…';
  ruleOutput.innerHTML = '<span class="cursor-blink"></span>';
  currentRuleText = '';

  await streamFromServer('/api/generate-rule', { policyText }, (piece) => {
    currentRuleText += piece;
    ruleOutput.innerHTML = escapeHtml(currentRuleText) + '<span class="cursor-blink"></span>';
  });

  ruleOutput.textContent = currentRuleText;
  ruleStatus.textContent = 'rule ready';
  generateButton.disabled = false;
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

generateButton.addEventListener('click', generateRule);

function addPendingLedgerRow(claimId) {
  if (ledger.children.length === 0) ledgerHint.textContent = '';

  const row = document.createElement('div');
  row.className = 'ledger-row';
  row.innerHTML = `
    <div class="stamp pending">pending</div>
    <div class="ledger-body">
      <div class="ledger-claim-id">${escapeHtml(claimId || 'unlabeled claim')}</div>
      <div class="ledger-reasoning"><span class="cursor-blink"></span></div>
    </div>
  `;
  ledger.prepend(row);
  return row;
}

function applyVerdictToRow(row, fullText) {
  const stampBox = row.querySelector('.stamp');
  const reasoningBox = row.querySelector('.ledger-reasoning');

  const verdictMatch = fullText.match(/VERDICT:\s*(APPROVED|FLAGGED)/i);
  const verdict = verdictMatch ? verdictMatch[1].toUpperCase() : null;
  const explanation = fullText.replace(/VERDICT:\s*(APPROVED|FLAGGED)/i, '').trim();

  reasoningBox.textContent = explanation || fullText;

  if (verdict === 'APPROVED') {
    stampBox.className = 'stamp approved';
    stampBox.textContent = 'approved';
  } else if (verdict === 'FLAGGED') {
    stampBox.className = 'stamp flagged';
    stampBox.textContent = 'flagged';
  } else {
    stampBox.className = 'stamp pending';
    stampBox.textContent = 'unclear';
  }
}

claimForm.addEventListener('submit', async (event) => {
  event.preventDefault();

  if (!currentRuleText) {
    ruleStatus.textContent = 'generate a rule first';
    return;
  }

  const formData = new FormData(claimForm);
  const claim = Object.fromEntries(formData.entries());

  runClaimButton.disabled = true;
  const row = addPendingLedgerRow(claim.claimId);
  const reasoningBox = row.querySelector('.ledger-reasoning');
  let liveText = '';

  await streamFromServer(
    '/api/evaluate-claim',
    { policyText: policyInput.value.trim(), ruleText: currentRuleText, claim },
    (piece) => {
      liveText += piece;
      reasoningBox.innerHTML = escapeHtml(liveText) + '<span class="cursor-blink"></span>';
    }
  );

  applyVerdictToRow(row, liveText);
  runClaimButton.disabled = false;
  claimForm.reset();
});
