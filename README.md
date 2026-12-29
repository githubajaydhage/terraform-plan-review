# Terraform plan review

**Live: https://githubajaydhage.github.io/terraform-plan-review/**

A long Terraform plan hides the one line that matters. This tool reads the plan and puts that line first: the database that is replaced instead of changed, the port that opens to the internet, the policy that allows everything.

- Works with AWS, Azure and Google Cloud resources
- Shows why something is replaced, not only that it is
- Values that Terraform marks as sensitive are never shown, not even in part
- In the browser the plan never leaves your computer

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
