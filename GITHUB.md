# GitHub setup for RelayDesk v2

**Existing repository** — [mendoza-i/smart-AI-customersupport](https://github.com/mendoza-i/smart-AI-customersupport)

**Optional new name** — relaydesk-ai-customer-support

The project works under either name. The About fields are GitHub settings. Committing this file alone does not update them.

## About description

A 12-node n8n workflow for customer support with guided password recovery, human escalation, persistent ticket history, and customer-confirmed resolution. Includes a Node.js demo and optional Gemini classification.

## Topics

Add these individually in the About settings or use the command below.

```text
n8n workflow-automation customer-support helpdesk ticket-management human-in-the-loop javascript nodejs webhooks gemini-api ai-automation automated-testing
```

## Update your existing repository from Git Bash

Open Git Bash in the extracted folder containing README.md. You need Node.js, Git and the GitHub CLI. Run `gh auth login` if you are signed out. This creates a fresh clone beside the extracted folder. Use a different destination if that folder already exists. Review the staged changes before pushing.

```bash
repo=mendoza-i/smart-AI-customersupport
gh auth status
gh auth setup-git
gh repo clone "$repo" ../relaydesk-publish
cp README.md GITHUB.md RelayDesk.json build.mjs engine.mjs classify.mjs index.html server.mjs test.mjs smoke.mjs .gitignore ../relaydesk-publish/
mkdir -p ../relaydesk-publish/.github/workflows
cp .github/workflows/test.yml ../relaydesk-publish/.github/workflows/
cd ../relaydesk-publish
node --test test.mjs
git add README.md GITHUB.md RelayDesk.json build.mjs engine.mjs classify.mjs index.html server.mjs test.mjs smoke.mjs .gitignore .github/workflows/test.yml
git diff --cached --stat
```

After checking the changes and tests, commit and push to the cloned default branch. If the branch is protected, create a feature branch and use a pull request.

```bash
git commit -m "feat: route support tickets through six native n8n branches"
git push
```

From inside that clone, apply the About description and topics with the following command. It preserves existing topics. You can also use the gear beside About on GitHub.

```bash
gh repo edit --description "A 12-node n8n workflow for customer support with guided password recovery, human escalation, persistent ticket history, and customer-confirmed resolution. Includes a Node.js demo and optional Gemini classification." --add-topic n8n,workflow-automation,customer-support,helpdesk,ticket-management,human-in-the-loop,javascript,nodejs,webhooks,gemini-api,ai-automation,automated-testing
```

## Suggested release

**v2.0.0 — Visible ticket routing in n8n**

Replaces the single decision node with a native Switch and six editable response branches. Adds eight demo events, nine webhook checks and a new webhook path. Existing users should import RelayDesk.json into a new workflow and change N8N_URL to the v2 production URL. The old workflow can remain available during testing.
