# Infrastructure

The first protected production pilot is defined by the repository-root `render.yaml`. See `docs/production-deployment.md` for provisioning and operating instructions.

AWS remains the target for a later stage that needs managed user identity, private S3 photo storage, asynchronous workflows, or tighter network isolation.

Local development does not require AWS, Render, Cognito, or S3. The default
Compose stack uses PostgreSQL, `AUTH_MODE=local_review`, local photo placeholders,
and disabled notification delivery. See
[`../docs/local-development-without-cloud.md`](../docs/local-development-without-cloud.md).

For a private ARM64 Raspberry Pi development review site deployed after CI,
see [`../docs/pi-development-deployment.md`](../docs/pi-development-deployment.md).

## Current infrastructure status

| Area | Repository state | External work still required |
| --- | --- | --- |
| Local stack | Delivered through Docker Compose and watchdog scripts | None for normal local review |
| Pi development review | Opt-in ARM64 image, CI deploy job, private Compose stack, and runbook delivered | Pi/Tailscale provisioning, SSH and GitHub credentials, first hosted validation |
| Protected pilot image | Delivered Dockerfile, health/readiness, migrations, non-root runtime, and `render.yaml` | Provisioned service, secrets, domain, smoke/rollback evidence |
| Cognito | Terraform modules and dev/prod environment definitions delivered | Apply with an authorized AWS account and bind real identities |
| S3 photos | Optional private/versioned Terraform module delivered | Enable, provision, validate lifecycle/CORS, and approve retention |
| Notification delivery | Webhook worker contract delivered | Select provider, configure authenticated gateway/callback, dashboards, alerts, and ownership |
| Full AWS application stack | Direction only | Networking, compute, database, eventing, deployment, and operations remain demand-gated |

## Cognito and Photo Storage

Terraform now manages separate Cognito environments and includes an optional S3 photo-storage module:

```text
infra/terraform/environments/dev
infra/terraform/environments/prod
infra/terraform/modules/cognito
infra/terraform/modules/s3-photos
```

### Disposable development sign-in

Choose the development AWS profile and account ID. Set `TF_VAR_app_origin` to the exact HTTPS address that already opens Grover on the phone (omit the trailing slash). Desktop-only testing defaults to `http://localhost:5173`.

```bash
export AWS_PROFILE='<development-profile>'
export TF_VAR_dev_account_id='<development-account-id>'
export TF_VAR_app_origin='https://<review-host>'
aws sts get-caller-identity
terraform -chdir=infra/terraform/environments/dev init
terraform -chdir=infra/terraform/environments/dev plan -out=create.tfplan
terraform -chdir=infra/terraform/environments/dev apply create.tfplan
terraform -chdir=infra/terraform/environments/dev output
```

Use the issuer, client ID and login domain to configure Grover. Follow the [hosted pilot runbook](../docs/hosted-pilot-runbook.md) to bind each synthetic identity to its Grover membership. This environment provisions Cognito only. The Grover web app and API need their own reachable HTTPS hosting.

Keep the development Terraform state between sessions and keep state and saved plans private. To retire this pool and its test users, use the same directory, state, profile and variable values. Inspect the deletion plan before applying it.

```bash
terraform -chdir=infra/terraform/environments/dev plan -destroy -out=remove.tfplan
terraform -chdir=infra/terraform/environments/dev apply remove.tfplan
```

Rebuilding creates fresh identities. Reconfigure Grover with the new outputs and bind the replacement users before testing.

Production requires an HTTPS application origin:

```bash
cp infra/terraform/environments/prod/terraform.tfvars.example \
  infra/terraform/environments/prod/terraform.tfvars
terraform -chdir=infra/terraform/environments/prod init
terraform -chdir=infra/terraform/environments/prod plan
```

Do not apply production until the Render URL or custom domain is final. Production enables mandatory MFA and Cognito deletion protection.

Production photo storage is disabled by default. Set `enable_photo_storage = true` in `infra/terraform/environments/prod/terraform.tfvars` when the pilot is ready for S3-backed photo evidence. The module blocks public access, enables bucket-owner-enforced ownership, server-side encryption, versioning, browser CORS for the application origin, incomplete upload cleanup after one day, archive transition after `photo_archive_after_days`, current-object deletion after `photo_delete_after_days`, and noncurrent-version deletion after `photo_noncurrent_delete_after_days`.

Validate the production outputs before wiring Render:

```bash
bash scripts/validate-cognito-hosted-pilot.sh
```

See `docs/hosted-pilot-runbook.md` for first-owner creation and membership binding.

## Future AWS layout

The following remains a growth target, not a claim about directories currently
implemented in this repository:

```text
infra/
  terraform/
    environments/
      dev/
      prod/
    modules/
      networking/
      ecs-api/
      rds/
      s3-photos/
      cognito/
      eventing/
```

## AWS Growth Direction

Use GitHub Actions with AWS OIDC to deploy without long-lived AWS access keys.
