# RelayDesk — AI Support Automation

**An n8n and JavaScript portfolio project for AI automation engineering.** RelayDesk helps a customer troubleshoot a forgotten GitHub password, asks what happened when a fix fails, and hands the conversation to a reviewer when automation runs out of useful steps. Only a customer confirmation closes a ticket.

The default demo runs locally with rules. Gemini can optionally classify new issues. No API key or paid service is required for the demo.

## Try it in two minutes

### Option A · Import into n8n

1. Create a blank workflow. Open the three-dot menu and select **Import from File**.
2. Choose [RelayDesk.json](RelayDesk.json). Click **Execute workflow**.
3. Open **Return ticket and history** and inspect the four output items. Expand each history array to see what happened.

| Example | Expected outcome | What to inspect |
| --- | --- | --- |
| Forgotten password, then confirmed | resolved | Two events, ending in confirm |
| Missing email, then a second failure | review | The reset and delivery fixes each appear once |
| Refund | review | Billing decision required |
| Service outage | review | Urgent priority |

The manual trigger replays fixed examples in memory. Change the messages in **Four sample conversations** to experiment. The interactive app below adds disk storage and the reviewer interface.

### Option B · Play both roles locally

Install [Node.js](https://nodejs.org/) 22 or 24. Extract the ZIP, open the folder containing this README in Git Bash, then run the following command.

```bash
node server.mjs
```

Open [the local workspace](http://127.0.0.1:3030). No npm install is needed. Use fictional data. The link in the first answer opens the real GitHub reset page. You can complete the demo without opening it or changing an account.

1. Pick **Forgot password**, then **Submit ticket**. Check that it says **Awaiting confirmation**.
2. Choose **Still stuck**. Enter “No email arrived in Chrome” and click **Send details**. Check that the advice changes to email delivery.
3. Choose **Still stuck** again. Open **Review queue** and inspect the earlier messages. Reload and select the same ticket to check persistence.
4. As the reviewer, enter “Please check your mailbox filtering rules.” Click **Send reviewer reply**. The ticket is still open.
5. As the customer, select **It worked**. Only now should you see **Resolved**.

Try “The link expired” for a different second fix, or **Request a person** to skip troubleshooting. Try **Billing** and **Outage** to see priority handling. Stop with Ctrl+C. To reset the demo, stop the app and move tickets.json out of the project folder.

### Option C · Run the app through n8n

Import the workflow on a **private local** n8n instance. Publish it locally and copy the **Production URL** from **Support event**. Stop the local app, then restart it in Git Bash with your URL.

```bash
N8N_URL=http://127.0.0.1:5678/webhook/relaydesk-event node server.mjs
```

The header should show **n8n**. Repeat Option B and check n8n executions. Each action makes one POST. The app validates the action locally, passes the ticket and event to n8n, checks the returned status, history length and reply against the local rules, then saves the result. If the webhook fails, the change is discarded. Check the URL, publication status and workflow version. The test URL only works while n8n is listening for a test event.

The bundled webhook has no authentication. Keep it private. Do not expose it on a public host. The webhook alone is stateless and trusts the supplied history. The local app owns the stored copy.

## How it works

```mermaid
flowchart TD
  A[Customer issue] --> B{Issue type}
  B -->|Routine reset| C[Send verified steps]
  B -->|Billing, incident or unclear| H[Human review]
  C --> D{Customer confirms?}
  D -->|Yes| E[Resolved]
  D -->|First failure| F[Request error details]
  F -->|Missing email or expired link| G[Try a different fix]
  G --> D
  F -->|Unknown problem| H
  D -->|Still stuck or requests help| H
  H --> I[Reviewer replies]
  I --> D
```

**n8n nodes** — Run examples starts the manual demo. Four sample conversations supplies the events. Support event accepts live POST requests from the app. Both routes reach Apply support rules, which processes each event. Return ticket and history exposes the result. A sticky note explains the quick test.

**State** — The app stores IDs, priorities, categories, attempted fixes, reasons, timestamps, messages, replies and request IDs in tickets.json. A repeated request ID returns the ticket’s current state. Two separately submitted messages with different IDs can create separate tickets. Stale updates are rejected using the history length. A single running server handles one write at a time.

**Support guide** — The fixed instructions use [GitHub’s password reset documentation](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/updating-your-github-access-credentials#requesting-a-new-password). The app cannot access accounts, send reset emails, approve refunds or verify a real recovery. It records the customer’s answer. This independent demo has no affiliation with GitHub.

## Optional Gemini classifier

Set GEMINI_API_KEY and GEMINI_MODEL in the server environment. Choose an available [Gemini model supporting structured output](https://ai.google.dev/gemini-api/docs/structured-output). In Git Bash, enter the key only at the hidden prompt.

```bash
read -rs -p "Gemini key: " GEMINI_API_KEY
export GEMINI_API_KEY
read -rp "Gemini model ID: " GEMINI_MODEL
export GEMINI_MODEL
node server.mjs
# After stopping the app
unset GEMINI_API_KEY GEMINI_MODEL
```

When both variables are set, the server sends eligible initial messages to Google. Usage charges may apply. The local rules intercept explicit handoffs, obvious incidents, billing and some prior attempts first. Gemini can return password, billing, urgent or review. Unrecognized output or an API failure gets one retry, then human review. The model cannot write instructions, choose links, contact staff or close a ticket. Inspect the ticket source and reason to check which route ran. A live Gemini call was not verified.

## Code map and development

| File | Purpose |
| --- | --- |
| RelayDesk.json | Importable n8n workflow, including example events |
| engine.mjs | Shared ticket state transitions and support copy |
| build.mjs | Generates the workflow from the engine and example conversations |
| server.mjs | Local HTTP endpoints, validation, storage and optional webhook |
| classify.mjs | Optional Gemini request, allowlist, timeout and retry |
| index.html | Customer and reviewer interface |
| test.mjs | Regression tests using Node’s built-in test runner |
| .github/workflows/test.yml | Runs tests and checks generated JSON on pushes and pull requests |
| .gitignore | Excludes local tickets, environment files and logs |

Edit engine.mjs for behavior or build.mjs for examples and node layout. Rebuild before reimporting. Direct edits to the JSON are overwritten on rebuild.

```bash
node build.mjs
node --test test.mjs
git diff -- RelayDesk.json
```

**Local API** — GET /tickets returns the demo queue and mode. POST /tickets accepts JSON. Start with the example below. For updates include the returned id, a fresh requestId, and version equal to the current history length. Actions are start, failed, details, human, reply and confirm. Use message for the issue, follow-up details or reviewer reply.

```json
{"requestId":"demo-001","action":"start","message":"I forgot my GitHub password"}
```

## Verification and limits

- **Passed locally** — 14 automated tests on Node 24. These cover workflow fixtures, both second fixes, escalation, confirmation, invalid input, duplicate request IDs, stale updates, disk writes and mocked AI responses.
- **Passed in n8n 2.50.9** — JSON import, manual execution of four cases and a local webhook run from the browser through handoff, reviewer reply and customer confirmation.
- **Unverified** — Live Gemini responses, real-world classification accuracy and hosted GitHub Actions. Keyword rules can misread unusual phrasing.
- **Outside this MVP** — Real staff notifications, separate authenticated roles, actual screenshot uploads or image analysis, a production database, analytics and public deployment. Screenshot references are plain text only. Both roles share one interface and all demo tickets.
- **Privacy** — Ticket data is stored as plain text. n8n may also retain execution inputs and outputs. Keep all testing synthetic and never commit private data, credentials or unsanitized exports.

## Portfolio walkthrough

Start with a failed reset, show the second fix, then open the review queue. Explain why a successful workflow run can still leave a ticket unresolved. Show the automated test that enforces customer confirmation. A useful next extension is an authenticated reviewer inbox with a notification when a ticket first enters review.
