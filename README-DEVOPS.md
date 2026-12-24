# TRISPA CAFÉ | End-to-End DevSecOps Project

A QR-enabled café ordering application built with React, TypeScript, Node.js, Express, Firebase Authentication and Cloud Firestore. The project demonstrates a repeatable delivery pipeline, container security, local orchestration, infrastructure as code and an AWS-hosted demo.

**Author:** Keerthi Prudviraj  
**Repository:** [TRISPA-CAFE](https://github.com/keerthi-prudviraj/TRISPA-CAFE)  
**Demo:** [trispacafe.duckdns.org](https://trispacafe.duckdns.org) (availability depends on the running EC2 instance and access policy)

## Architecture

```mermaid
flowchart LR
    Dev[Developer] --> Git[GitHub]
    Git --> CI[Jenkins Windows agent]
    CI --> QA[TypeScript, tests, npm audit]
    QA --> Build[Docker image build]
    Build --> Scan[Trivy security gate and smoke test]
    Scan --> Hub[Docker Hub]
    Hub --> Kind[Local kind Kubernetes]
    Hub -->|Manual release of approved digest| App[EC2 Docker Compose app]
    Terraform -->|Provision and configure IAM| EC2[AWS EC2]
    Ansible -->|Server and proxy configuration| EC2
    EC2 --- App
    Browser[Customer browser] -->|HTTPS| DNS[DuckDNS / Nginx]
    DNS --> App
    Browser --> Auth[Firebase Authentication]
    Browser --> DB[Firestore security rules]
    App -->|AWS role / Workload Identity Federation| SA[Google service account]
    SA --> Auth
    SA --> DB
    Local[Local app metrics] --> Prom[Prometheus]
    Prom --> Graf[Grafana]
```

## Technologies

| Layer | Implementation |
| --- | --- |
| Application | React, TypeScript, Vite, Node.js, Express |
| Identity and data | Firebase Authentication, Cloud Firestore |
| Source control | Git, GitHub |
| CI/CD | Jenkins declarative pipeline, Windows Docker agent |
| Packaging and registry | Multi-stage Docker build, Docker Hub |
| DevSecOps | npm audit, Trivy, automated tests, container smoke test |
| Orchestration | Local kind Kubernetes, Deployment, Service, ConfigMap, Secret |
| Cloud infrastructure | AWS EC2, Terraform, restricted SSH, encrypted EBS, IMDSv2 |
| Configuration | Ansible, Docker Compose, Nginx |
| TLS and DNS | Let's Encrypt / Certbot, DuckDNS |
| Observability | Prometheus and Grafana (local stack) |
| Cross-cloud credentials | AWS IAM role and Google Workload Identity Federation |

## Delivery pipeline

1. Check out GitHub source.
2. Install locked dependencies and audit them.
3. Run TypeScript validation and automated tests.
4. Build the frontend and container image.
5. Scan the image with Trivy and enforce the configured vulnerability gate.
6. Run the container smoke test.
7. Push a versioned CI image to Docker Hub.
8. Load the image into kind and wait for a successful local Kubernetes rollout.
9. Promote the approved image digest to the existing EC2 Docker Compose deployment as a controlled release.

The AWS promotion is manual; the Jenkins pipeline automates CI, registry publishing and the local Kubernetes deployment. No EKS deployment is claimed.

## Validation evidence

| Check | Observed result |
| --- | --- |
| Backend automated tests | 12 passed in the security-hardening test run |
| Firestore emulator rule tests | 15 passed in staging validation |
| npm audit | 0 known vulnerabilities reported in the recorded audit |
| Jenkins build #9 | SUCCESS, including the configured Trivy gate and smoke test |
| Docker Hub | CI image `ci-9` published |
| Local Kubernetes | Successful rollout of `ci-9` |
| EC2 | `ci-9` container healthy; API health status `ok` |
| Production Firebase | Admin Auth and Firestore read-only connectivity checks passed |
| Production rules | Successfully deployed after staging validation |
| Local monitoring | Prometheus scrape UP and Grafana displayed application metrics |

Release image digest:

```text
sha256:a9d48db356b93d90c20eec01bb50603b8e0aff70d25f6ec515ca32226466160c
```

Evidence describes recorded runs, not a guarantee that all vulnerabilities or operational errors are absent.

## Security design

- Authenticated server-side order pricing and state transitions; direct client order writes are denied.
- Customer profiles and order visibility are restricted by ownership and staff branch permissions.
- Signed QR tokens and protected WebSocket subscriptions.
- Server-side Firebase Admin access using a dedicated Google service account and an AWS EC2 role through Workload Identity Federation, without an exported permanent Google service-account private key.
- HTTPS reverse proxy; application port is bound to loopback on EC2.
- Terraform restricts SSH to a trusted IP and enables encrypted root storage and required IMDSv2 tokens.
- Keep runtime secrets, private keys, credential caches, Terraform state and environment files out of Git.
- Staging and production Firebase projects are separated. Back up existing rules before coordinated app/rules releases.

**Demo scope:** The application is a portfolio and development demonstration, not an independently audited production commerce system. Online Razorpay and custom email OTP are not configured. A full security review, rotation of exposed credentials, end-to-end role/workflow verification, historical data integrity review and backup/restore validation are release requirements before accepting real customer data or payments. Local Grafana monitoring is not an EC2 monitoring deployment.

## Local development

Use the Node.js version declared by the repository's current Dockerfile and package configuration. Configure a dedicated development or staging Firebase project first; do not point test workloads at customer data.

```bash
npm ci
npm run lint
npm test
npm run build
npm audit --audit-level=high
```

Run the Firestore emulator in a separate terminal and execute the recorded rule tests:

```bash
firebase emulators:start --only firestore --project demo-trispa --config firebase.security.json
```

```bash
node tests/firestore-security.test.mjs
```

For local application and monitoring services, use the repository's Compose files after setting the required local environment configuration:

```bash
docker compose -p trispa-cafe -f docker-compose.yml -f compose.grafana.yml up -d
```

Import the included application dashboard in Grafana and select the correct Prometheus data source. Keep the monitoring endpoints private.

## Operations and troubleshooting

- Review Jenkins console logs and preserve the approved image digest.
- Inspect Kubernetes rollout status in the explicit local kind context.
- Check the EC2 container health endpoint locally and validate Nginx syntax before reloading.
- Use the correct environment-specific Firebase project and database ID.
- Promote only an approved image; maintain a compatible backup of the previous app configuration and Firestore rules. Roll back these together if necessary.
- Stop or clean up unused cloud resources and monitor account usage. Do not destroy Terraform-managed storage or infrastructure without verifying the consequences.

### Selected troubleshooting examples

| Symptom | Resolution |
| --- | --- |
| Jenkins Docker registry login rejected | Verified the credential binding and isolated Docker login configuration; restored successful pipeline push |
| Container image vulnerability gate | Updated base image and validated alternatives through the scanner and smoke tests |
| SSH timeout | Identified an expired dynamic-IP allowlist and IPv4 connectivity issue; used the permitted IP and working DNS64/IPv6 route |
| Grafana panels returned no data | Verified Prometheus query responses and corrected the dashboard data source UID |
| Cloud Firebase Admin access | Configured an EC2 instance profile and federated Google identity, then validated read-only Auth and Firestore calls |

## Repository guide

- `Jenkinsfile` — CI/CD pipeline
- `Dockerfile` / `docker-compose.yml` — container and local services
- `k8s/` — Kubernetes manifests
- `terraform/` — AWS infrastructure and IAM identity resources
- `firestore.rules` — database access rules
- `tests/` — backend and Firestore security tests
- `monitoring/` / `compose.grafana.yml` — local observability

Ansible playbooks and the EC2-specific Compose configuration were executed on the server; add sanitized copies to the repository if they are not already tracked. Never publish the live environment file, credentials, or customer records.
