// The parts, the steps and the setup that arch.mjs shows
export default {
 "lead": "Terraform writes its plan to a file. The same 90 lines of code read that file on this page and in your pipeline, and put the one line that matters first.",
 "parts": {
  "secrets": {
   "at": "3 1",
   "name": "Secret filter",
   "what": "Values that Terraform marks as sensitive are dropped before anything is shown. They never leave this function.",
   "code": {
    "file": "src/review.mjs",
    "line": 21,
    "lines": 1,
    "text": "if (sb === true || sa === true) { if (JSON.stringify(b) !== JSON.stringify(a) || un === true) out.push({ path: path(at), secret: true }); return; }"
   }
  },
  "page": {
   "at": "4 1",
   "name": "This page",
   "what": "Reads the file in your browser. Nothing is uploaded, and the page is not allowed to talk to any other address.",
   "code": {
    "file": "web/index.html",
    "line": 3,
    "lines": 1,
    "text": "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; base-uri 'none'; form-action 'none'\">"
   }
  },
  "terraform": {
   "at": "1 2",
   "name": "Terraform",
   "what": "Compares your files with what exists, and writes down what it would do. Nothing is changed yet.",
   "try": "terraform plan -out=plan.out",
   "where": "in your terminal"
  },
  "plan": {
   "at": "2 2",
   "name": "The plan as JSON",
   "what": "The same plan for programs: every resource with its values before and after. A long one easily has thousands of lines.",
   "try": "terraform show -json plan.out > plan.json",
   "where": "in your terminal"
  },
  "review": {
   "at": "3 2",
   "name": "Review",
   "what": "Goes through every resource, asks the rules, and sorts the result so that the worst comes first.",
   "code": {
    "file": "src/review.mjs",
    "line": 72,
    "lines": 1,
    "text": "const findings = all.flatMap(r => look(r.raw, r.action)).sort((x, y) => Object.keys(LEVELS).indexOf(x.level) - Object.keys(LEVELS).indexOf(y.level));"
   }
  },
  "command": {
   "at": "4 2",
   "name": "Command",
   "what": "The same review in a terminal or a pipeline. It ends with an error when something serious is found.",
   "code": {
    "file": "cli.mjs",
    "line": 15,
    "lines": 1,
    "text": "process.exit(!args.includes('--warn-only') && r.findings.some(f => f.level === 'stop') ? 1 : 0);"
   },
   "try": "terraform show -json plan.out | npx github:githubajaydhage/terraform-plan-review",
   "where": "in your terminal"
  },
  "rules": {
   "at": "3 3",
   "name": "Rules",
   "what": "Is data lost? Does something open to the internet? Does somebody get too many rights? Is a protection switched off?",
   "code": {
    "file": "src/review.mjs",
    "line": 50,
    "lines": 2,
    "text": "if (gone && DATA.test(r.type)) say('stop', action === 'replace' ? 'This is destroyed and created again, empty' : 'This is destroyed, with the data in it', 'Check tha …\nelse if (gone && PLATFORM.test(r.type)) say('stop', action === 'replace' ? 'This is destroyed and built again' : 'This is destroyed', 'Everything that runs in it or …"
   }
  },
  "comment": {
   "at": "4 3",
   "name": "Pull request",
   "what": "With `--markdown`, the result is ready to be posted as a comment, so the reviewer sees it before clicking on approve.",
   "code": {
    "file": "src/review.mjs",
    "line": 82,
    "lines": 3,
    "text": "export function markdown(r) {\n  const lines = [`### ${headline(r)}`, ''];\n  for (const f of r.findings) lines.push(`- **${LEVELS[f.level]}:** \\`${f.address}\\`. ${f.message}. ${f.why}`);"
   }
  }
 },
 "links": [
  "terraform plan",
  "plan review",
  "review secrets",
  "review rules",
  "review page",
  "review command",
  "command comment"
 ],
 "flows": [
  {
   "name": "Follow a dangerous plan",
   "steps": [
    {
     "path": "terraform plan",
     "say": "Somebody switches on encryption for an old database. Terraform can only do that by building a new one, and says so somewhere in the middle of a long list."
    },
    {
     "path": "plan review",
     "say": "The review looks at the actions. Delete and create together mean: destroyed and built again, empty.",
     "code": {
      "file": "src/review.mjs",
      "line": 10,
      "lines": 4,
      "text": "export function actionOf(change) {\n  const a = change?.actions || [];\n  return a.includes('delete') && a.includes('create') ? 'replace' : a[0] || 'no-op';\n}"
     }
    },
    {
     "path": "review rules",
     "say": "The rules know which resources hold data. Losing one of them is a reason to stop."
    },
    {
     "path": "review secrets",
     "say": "The password of the database is in the plan too. It is dropped, and only \"sensitive\" is shown."
    },
    {
     "path": "review command",
     "say": "The finding comes first, with the reason and what to check. The pipeline stops."
    },
    {
     "path": "command comment",
     "say": "The pull request shows it to everybody, before anyone types yes."
    }
   ]
  }
 ],
 "setup": [
  {
   "has": "terraform plan",
   "say": "Write your plan to a file, and turn it into JSON.",
   "run": "terraform plan -out=plan.out\nterraform show -json plan.out > plan.json"
  },
  {
   "has": "review secrets rules page",
   "say": "Open `plan.json` at the top of this page, or drop it anywhere. It stays on your computer."
  },
  {
   "has": "command",
   "say": "Or stay in the terminal.",
   "run": "npx github:githubajaydhage/terraform-plan-review plan.json"
  },
  {
   "has": "comment",
   "say": "In GitHub Actions, two lines after your plan are enough. Add `--warn-only` to report without stopping.",
   "run": "- run: terraform plan -out=plan.out\n- run: terraform show -json plan.out | npx github:githubajaydhage/terraform-plan-review"
  }
 ],
 "real": [
  "It knows the common resources of AWS, Azure and Google Cloud, and not every one that exists. A quiet result does not mean the plan is safe.",
  "Plans contain secrets. Do not keep `plan.out` or `plan.json` as a public file of your pipeline.",
  "For rules of your own, use a policy tool such as OPA or Checkov next to it."
 ],
 "repo": "terraform-plan-review",
 "commit": "082e1f7566de"
};
