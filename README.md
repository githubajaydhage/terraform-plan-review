# Terraform plan review

**Live: https://githubajaydhage.github.io/terraform-plan-review/**

A long Terraform plan hides the one line that matters. This tool reads the plan and puts that line first: the database that is replaced instead of changed, the port that opens to the internet, the policy that allows everything.

- Works with AWS, Azure and Google Cloud resources
- Shows why something is replaced, not only that it is
- Values that Terraform marks as sensitive are never shown, not even in part
- In the browser the plan never leaves your computer

## Architecture

Terraform writes its plan to a file. The same 90 lines of code read that file on this page and in your pipeline, and put the one line that matters first. On the page you can click through the same map, with the code behind every part: https://githubajaydhage.github.io/terraform-plan-review/#architecture

```mermaid
flowchart LR
  secrets["Secret filter"]
  page["This page"]
  terraform["Terraform"]
  plan["The plan as JSON"]
  review["Review"]
  command["Command"]
  rules["Rules"]
  comment["Pull request"]
  terraform --> plan
  plan --> review
  review --> secrets
  review --> rules
  review --> page
  review --> command
  command --> comment
```

**Follow a dangerous plan, step by step**

1. Somebody switches on encryption for an old database. Terraform can only do that by building a new one, and says so somewhere in the middle of a long list.
2. The review looks at the actions. Delete and create together mean: destroyed and built again, empty.
3. The rules know which resources hold data. Losing one of them is a reason to stop.
4. The password of the database is in the plan too. It is dropped, and only "sensitive" is shown.
5. The finding comes first, with the reason and what to check. The pipeline stops.
6. The pull request shows it to everybody, before anyone types yes.

## Use it in a pipeline

```yaml
- run: terraform plan -out=plan.out
- run: terraform show -json plan.out | npx github:githubajaydhage/terraform-plan-review
```

It ends with an error when something serious is found. Add `--warn-only` to only report it, or `--markdown` to get a comment for a pull request.

## What makes it stop

| Finding | Examples |
|---|---|
| Data is lost | A database, bucket, disk, key or volume is destroyed or replaced |
| The ground moves | A cluster, network or DNS zone is destroyed or replaced |
| Open to the internet | Any port except 80 and 443, a public database, a public bucket |
| Too many rights | `*` on `*`, AdministratorAccess, owner or editor |
| Protection is removed | Deletion protection is turned off |

It knows the common resources, not every one that exists. A quiet result means nothing on this list was found, not that the plan is safe.

```
npm test
```
