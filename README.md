# ☕ TRISPA CAFÉ

### Smart Café Management Platform | End-to-End DevSecOps on AWS

**Five Hearts. One Brew.**

TRISPA CAFÉ is a live, full-stack, multi-branch café management application. Customers can browse the menu, order from their phones using table-specific QR codes and track their orders, while dedicated staff portals support kitchen, waiter, cashier, branch administration and owner operations.

This project demonstrates the complete software delivery lifecycle: from application development and GitHub source control to automated CI/CD, security scanning, Kubernetes orchestration, AWS deployment, infrastructure automation and observability.

[**🌐 Open the live website**](https://trispacafe.duckdns.org) · [**🐳 Docker Hub**](https://hub.docker.com/r/prudvirajkeerthi/trispa-cafe) · [**LinkedIn**](https://www.linkedin.com/in/prudviraj-keerthi-711776257)

![AWS](https://img.shields.io/badge/AWS-EC2-FF9900?logo=amazonwebservices&logoColor=white)
![Jenkins](https://img.shields.io/badge/Jenkins-CI%2FCD-D24939?logo=jenkins&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Containers-2496ED?logo=docker&logoColor=white)
![Kubernetes](https://img.shields.io/badge/Kubernetes-kind-326CE5?logo=kubernetes&logoColor=white)
![Terraform](https://img.shields.io/badge/Terraform-IaC-844FBA?logo=terraform&logoColor=white)
![Ansible](https://img.shields.io/badge/Ansible-Automation-EE0000?logo=ansible&logoColor=white)
![Trivy](https://img.shields.io/badge/Trivy-DevSecOps-1904DA?logo=aqua&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-Auth%20%26%20Firestore-FFCA28?logo=firebase&logoColor=black)
![Prometheus](https://img.shields.io/badge/Prometheus-Metrics-E6522C?logo=prometheus&logoColor=white)
![Grafana](https://img.shields.io/badge/Grafana-Dashboards-F46800?logo=grafana&logoColor=white)

---

## 1. Project at a glance

| Area | Implementation |
| --- | --- |
| Business problem | Simplify café ordering, table service and multi-branch operations |
| Solution | Responsive QR-enabled ordering and role-based management platform |
| Live environment | AWS EC2, Ubuntu, Docker Compose, Nginx and HTTPS |
| Delivery | Jenkins automates build, testing, vulnerability scanning, image publishing and local Kubernetes rollout |
| Infrastructure | Terraform provisions AWS resources; Ansible configures the server |
| Security | Firebase identity, Firestore rules, server-side authorization and keyless cross-cloud credentials |
| Observability | Local Prometheus metrics and Grafana dashboard |
| Deployment status | Live application accessible across mobile devices; release image `ci-9` deployed on EC2 |

## 2. Application features

| Portal | Route | Function |
| --- | --- | --- |
| Customer | `/menu`, `/account` | Browse menu, sign in, scan table QR, order, track orders and view loyalty points |
| Owner | `/owner` | Multi-branch analytics, revenue views, expenses and role management |
| Branch admin | `/admin` | Manage products, offers, inventory, tables and QR codes |
| Kitchen | `/kitchen` | Kitchen display, incoming orders and preparation status |
| Waiter | `/waiter` | Ready-order queues, table service and customer assistance |
| Cashier | `/cashier` | Counter ordering, settlement records and cash-register operations |

The application uses real-time Firestore listeners and authenticated WebSocket subscriptions. Cash/counter payment is the supported checkout path in the deployed release; live online Razorpay checkout has not been enabled.

## 3. System architecture

```mermaid
flowchart TB
    subgraph Delivery["CI/CD and Infrastructure Automation"]
        Dev["Developer"] --> Git["GitHub"]
        Git --> Jenkins["Jenkins · Windows agent"]
        Jenkins --> Quality["Install · Audit · Lint · Test"]
        Quality --> Build["Build Docker image"]
        Build --> Security["Trivy scan · Smoke test"]
        Security --> Registry["Docker Hub"]
        Registry --> Kind["Local Kubernetes · kind"]
        TF["Terraform"] --> AWSInfra["EC2 · Security group · IAM · EBS"]
        Ansible["Ansible"] --> Host["Ubuntu EC2 host"]
    end
    subgraph Cloud["AWS-hosted Live Application"]
        Customer["Customer / Staff browser"] -. "DNS lookup" .-> Duck["DuckDNS"]
        Customer -->|"HTTPS 443"| Nginx["Nginx reverse proxy · TLS"]
        Nginx -->|"Loopback :3000"| App["Docker Compose · React / Express"]
        AWSInfra --> Host
        Host --- Nginx
        Host --- App
        Registry -->|"Approved digest · manual promotion"| App
    end
    subgraph GCP["Firebase / Google Cloud"]
        WIF["Workload Identity Federation"]
        SA["Dedicated Google service account"]
        Auth["Firebase Authentication"]
        DB["Cloud Firestore"]
        App -->|"EC2 role credentials"| WIF
        WIF --> SA
        SA --> Auth
        SA --> DB
        Customer -->|"Sign-in"| Auth
        Customer -->|"Client access controlled by rules"| DB
    end
    subgraph Observe["Local Observability"]
        LocalApp["Application metrics"] --> Prom["Prometheus"]
        Prom --> Grafana["Grafana dashboard"]
    end
```

**Architecture explanation:** Jenkins creates and validates a versioned image, then deploys it to the local Kubernetes cluster. An approved image digest is manually promoted to the live AWS EC2 environment. Nginx terminates HTTPS and proxies to the application, while Firebase provides identity and persistent data. The server obtains short-lived Google credentials through its AWS IAM role.

## 4. DevSecOps delivery pipeline

```mermaid
flowchart LR
    A[GitHub checkout] --> B[npm ci]
    B --> C[Dependency audit]
    C --> D[TypeScript validation]
    D --> E[Automated tests]
    E --> F[Production build]
    F --> G[Docker build]
    G --> H[Trivy security scan]
    H --> I[Container smoke test]
    I --> J[Docker Hub push]
    J --> K[Local Kubernetes rollout]
    K --> L[Approved EC2 release]
```

| Stage | Purpose |
| --- | --- |
| Checkout and install | Fetch source and install dependencies from the lockfile |
| Dependency audit | Identify known npm vulnerabilities |
| Validate and test | Detect TypeScript errors and regressions |
| Build | Package the frontend and backend into a multi-stage container image |
| Trivy security gate | Scan image vulnerabilities and fail the pipeline according to its configured severity threshold |
| Smoke test | Check that the container starts and the health endpoint responds |
| Publish | Push build-numbered tags to Docker Hub |
| Deploy | Update the local Kubernetes Deployment and wait for rollout success |
| Promote | Release the approved image digest to AWS EC2 |

The final EC2 promotion is a separate controlled release step rather than an automated Jenkins cloud-deployment stage.

## 5. Cloud infrastructure and deployment

### AWS EC2

- Ubuntu Linux running the application via Docker Compose.
- Nginx reverse proxy and Let's Encrypt HTTPS certificate.
- Public web traffic on ports 80/443; SSH restricted to a trusted IP.
- Application port 3000 bound to loopback.
- Encrypted EBS root storage, required IMDSv2 and an EC2 instance profile.

### Infrastructure as Code and configuration management

- **Terraform:** EC2, security group, SSH public key, IAM role and instance profile.
- **Ansible:** Installed/configured Docker, Docker Compose and Nginx; repeat runs of the server setup returned zero changes.
- **Kubernetes:** Local kind cluster, namespace, Deployment, ClusterIP Service, configuration, secrets and readiness checks.
- **DNS and TLS:** DuckDNS hostname and Certbot-managed certificates.

Local Kubernetes is a separate deployment from AWS EC2 Docker Compose. No managed EKS cluster is claimed.

## 6. Security engineering

| Control | Implementation |
| --- | --- |
| Authentication | Firebase Google and Email/Password authentication |
| Authorization | Role and branch checks, server-side authorization and protected API endpoints |
| Data isolation | Customer-owned order reads, role-restricted staff access and Firestore security rules |
| Pricing and payment integrity | Server-calculated totals; clients cannot directly write orders or mark payment status |
| QR security | Signed tokens and persistent signing secret |
| Container security | Multi-stage build, non-root application runtime and Trivy scans |
| Configuration secrets | Environment files and runtime secret material kept out of Git |
| Network security | HTTPS, restricted SSH, private application port and protected metrics |
| Cross-cloud authentication | AWS IAM role to Google Workload Identity Federation; no exported permanent service account private key |

### Keyless AWS-to-Firebase authentication

```mermaid
flowchart LR
    A["EC2 app container"] --> B["IMDSv2 · AWS IAM role"]
    B --> C["Google Security Token Service"]
    C --> D["Workload Identity Pool · restricted AWS role"]
    D --> E["Google service account · scoped roles"]
    E --> F["Firebase Auth and Firestore"]
```

A dedicated Google service account has datastore and Firebase Auth viewing permissions required for the tested backend connectivity. The federated provider restricts identities to the designated AWS role.

## 7. Verified deployment results

Recorded results as of **24 December 2026**:

| Validation | Result |
| --- | --- |
| Backend automated tests | **12/12 passed** |
| Firestore emulator security tests | **15/15 passed** |
| npm dependency audit | **0 reported vulnerabilities** during the recorded audit |
| Jenkins build #9 | **SUCCESS** |
| Trivy and container smoke gate | **Passed** in build #9 |
| Docker image publishing | **ci-9 pushed successfully** |
| Local Kubernetes rollout | **Successful** |
| Live EC2 application | **Healthy**; API health returned `ok` |
| Keyless Firebase integration | **Auth and Firestore connected** |
| Production Firestore security rules | **Deployed successfully** |
| Monitoring | **Prometheus target UP; Grafana metrics visible** |
| Public website | **Mobile access confirmed by the project owner** |

**Approved release image:** `prudvirajkeerthi/trispa-cafe:ci-9`

**Release digest:**

```text
sha256:a9d48db356b93d90c20eec01bb50603b8e0aff70d25f6ec515ca32226466160c
```

These are results of recorded validation runs, not a claim that all future builds or all vulnerabilities are covered.

## 8. Monitoring and observability

The local monitoring stack collects application metrics with Prometheus and visualizes them in Grafana.

The application observability dashboard includes:

- Scrape health and server uptime.
- HTTP request rate and traffic.
- Recorded API errors and error rate.
- Active WebSocket clients and recorded broadcasts.
- Signed QR token counts.

The dashboard and Compose configuration are maintained in the repository. This monitoring configuration was verified locally; separate EC2-wide monitoring is not claimed.

## 9. Real-world troubleshooting

| Problem | Diagnosis and resolution |
| --- | --- |
| Jenkins Docker Hub authentication failed | Isolated Docker registry credentials, checked the Jenkins binding and restored successful authenticated image publishing. |
| Container security gate failed | Reviewed base-image vulnerabilities, evaluated alternative runtimes, rebuilt and validated through Trivy and smoke testing. |
| EC2 SSH connection timed out | Identified changed public-IP allowlist entries and an IPv4 connectivity issue; updated the trusted CIDR and used the working DNS64/IPv6 route. |
| Grafana displayed “No data” | Verified Prometheus targets and API queries, then corrected the imported dashboard's data-source UID. |
| Firebase Admin SDK needed cloud authentication | Attached an EC2 IAM role, configured Workload Identity Federation and verified Auth and Firestore connectivity. |
| Website returned HTTP 403 on other devices | Identified the Nginx IP allowlist and adjusted the web-access policy while preserving SSH and backend port restrictions. |

## 10. Technology stack

| Category | Technologies |
| --- | --- |
| Frontend | React, TypeScript, Vite, Tailwind CSS |
| Backend | Node.js, Express, WebSocket |
| Identity and database | Firebase Authentication, Cloud Firestore |
| Version control and CI | Git, GitHub, Jenkins |
| Containers and orchestration | Docker, Docker Compose, Docker Hub, Kubernetes (kind) |
| Infrastructure and automation | AWS EC2, Terraform, Ansible, Linux |
| Application security | Trivy, npm audit, Firebase Rules, AWS IAM, Workload Identity Federation |
| Networking | Nginx, HTTPS, Certbot, DuckDNS |
| Observability | Prometheus, Grafana |

## 11. Repository structure

```text
TRISPA-CAFE/
├── src/                            # React application and portals
├── public/                         # Static assets
├── server.ts                       # Express API and WebSocket backend
├── tests/                          # Backend and Firestore security tests
├── firestore.rules                 # Database access rules
├── firebase.security.json          # Firestore emulator and rules configuration
├── Dockerfile                      # Multi-stage application image
├── docker-compose.yml              # Local services
├── compose.grafana.yml             # Grafana service overlay
├── Jenkinsfile                     # Declarative delivery pipeline
├── k8s/                            # Local Kubernetes manifests
├── terraform/                      # AWS IaC and identity resources
├── nginx/                          # Nginx configuration
├── monitoring/                     # Prometheus and Grafana configuration
├── .env.example                    # Configuration template
└── README.md                       # Project documentation
```

The server-specific Ansible playbooks and EC2 Compose overrides were executed on the server. Sanitized copies should be committed if not already present; live credential files and private server configuration must remain out of Git.

## 12. Getting started

### Prerequisites

- Git, Node.js compatible with the repository's Dockerfile and npm.
- A dedicated staging Firebase project.
- Docker Desktop or Docker Engine with Compose for container-based development.
- Firebase CLI and supported Java runtime for emulator-based security tests.

Clone the repository (access is required if it is private):

```bash
git clone https://github.com/keerthi-prudviraj/TRISPA-CAFE.git
cd TRISPA-CAFE
npm ci
```

Before starting, configure a staging Firebase web configuration and a local `.env` from `.env.example`. Enable the intended auth providers and authorize the local development domain. For protected backend operations, configure staging-only Application Default Credentials.

Required protected-backend settings include:

| Variable | Description |
| --- | --- |
| `APP_URL` | Exact application origin |
| `FIREBASE_PROJECT_ID` | Intended Firebase project |
| `FIRESTORE_DATABASE_ID` | Firestore database ID |
| `GOOGLE_APPLICATION_CREDENTIALS` | Protected ADC configuration path |
| `OWNER_EMAIL` | Intended verified owner account |
| `QR_SIGNING_SECRET` | Optional persistent server-side signing secret override |

Do not commit actual credential values, personal data or runtime state.

```bash
npm run lint
npm test
npm run build
npm audit --audit-level=high
npm run dev
```

### Firestore rules tests

Start the emulator in one terminal:

```bash
firebase emulators:start --only firestore --project demo-trispa --config firebase.security.json
```

In another terminal:

```bash
node tests/firestore-security.test.mjs
```

### Local monitoring

After checking that the Compose image and Firebase configuration point to your intended non-production environment:

```bash
docker compose -p trispa-cafe -f docker-compose.yml -f compose.grafana.yml up -d
```

Use the repository's dashboard JSON and select the connected Prometheus data source.

## 13. Operational scope and next improvements

The application is live and the engineering controls listed above have been implemented and validated in the recorded runs. A full independent security audit and all business-workflow acceptance tests have not been completed.

Before accepting real customer data or live payments, complete remaining security review, exposed-credential rotation, existing data integrity review, backup/restore verification and payment integration validation. Additional improvements include cloud monitoring, automated EC2 promotion, distributed rate limiting and further role/workflow coverage.

Keep private resources and customer records protected, coordinate application and database-rule updates, and monitor cloud usage.

---

## Developer

**Keerthi Prudviraj**  
B.Tech Computer Science Engineering | Aspiring DevOps & Cloud Engineer

- GitHub: [keerthi-prudviraj](https://github.com/keerthi-prudviraj)
- LinkedIn: [Prudviraj Keerthi](https://www.linkedin.com/in/prudviraj-keerthi-711776257)

**Project focus:** Designing, securing, automating, deploying and troubleshooting an end-to-end cloud application.
