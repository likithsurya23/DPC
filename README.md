# Digital Product Catalogue (DPC-Web)

An interactive web application for exploring SHARP MFP series printers, configuring compatible accessories, visualizing configured products in real environments through augmented reality (AR), and preparing customer-specific sales proposals.

> **Documentation status:** This README reflects the reported application implementation. The repository source was not available for direct inspection when this document was prepared. Confirm exact dependency versions, environment keys, API contracts, collection names, deployment settings and test results against the current code before publishing. AWS production infrastructure is planned, not represented as deployed.

## Table of contents

1. [Project overview](#1-project-overview)
2. [Key features](#2-key-features)
3. [Technology stack](#3-technology-stack)
4. [Application workflow](#4-application-workflow)
5. [System architecture](#5-system-architecture)
6. [Project structure](#6-project-structure)
7. [Local development](#7-local-development)
8. [Environment configuration](#8-environment-configuration)
9. [REST API](#9-rest-api)
10. [3D processing and AR](#10-3d-processing-and-ar)
11. [AR session lifecycle](#11-ar-session-lifecycle)
12. [Sales proposals and PDF](#12-sales-proposals-and-pdf)
13. [Database design](#13-database-design)
14. [Performance optimization](#14-performance-optimization)
15. [Security and privacy](#15-security-and-privacy)
16. [Device compatibility](#16-device-compatibility)
17. [Deployment](#17-deployment)
18. [Application screenshots](#18-application-screenshots)
19. [Testing and validation](#19-testing-and-validation)
20. [Troubleshooting](#20-troubleshooting)
21. [Known limitations](#21-known-limitations)
22. [Future enhancements](#22-future-enhancements)
23. [Contributing, ownership and licensing](#23-contributing-ownership-and-licensing)

## 1. Project overview

DPC-Web replaces static product browsing with a configurable, interactive Virtual Experience. Sales representatives and customers can inspect MFP printers, explore component information, compare compatible accessory choices, review estimated configuration pricing, and view a configured product in an actual workspace using a mobile device.

The sales workflow also supports creating a customer-specific proposal, generating a PDF and sharing a configured product experience. The application separates persistent catalogue and proposal data from short-lived AR session state.

### Objectives

- Improve product understanding through interactive 3D presentation and hotspots.
- Simplify accessory selection and configuration review.
- Support real-world product visualization at the intended physical scale.
- Streamline sales proposal preparation and sharing.
- Provide a responsive experience across desktop, tablet and mobile.
- Reduce repeat asset downloads and avoid permanent AR token storage.

## 2. Key features

| Feature | Description |
| --- | --- |
| Product catalogue | Browse printer models, specifications and accessories. |
| Virtual Experience | Rotate, zoom and inspect 3D product models. |
| Dynamic configuration | Assemble selected, compatible accessories in real time. |
| Interactive hotspots | Display component-specific details. |
| Configuration summary | Review selected accessories and estimated pricing. |
| Augmented reality | Place and inspect a configured printer in a real environment. |
| Temporary QR access | Share an AR link with a default three-minute validity and five-device claim limit. |
| Sales proposal | Capture customer and sales information, quantities and authoritative backend pricing. |
| PDF preview | Generate, preview and download customer proposals with a product snapshot and QR code. |
| Save and share | Share a token-protected proposal or configured product experience. |
| Responsive UI | Desktop and mobile layouts with two-state configuration and summary panels. |
| Navigation | GSAP transitions, route prefetching and preparation indicators. |
| Asset optimization | Browser caching, scene reuse and mobile rendering optimization. |

## 3. Technology stack

| Layer | Technologies |
| --- | --- |
| Frontend | Next.js, React, JavaScript, Tailwind CSS |
| Animation | GSAP, @gsap/react |
| State and data | Zustand, TanStack Query |
| 3D | Three.js, React Three Fiber, React Three Drei |
| AR | WebXR, Google Model Viewer, Android Scene Viewer, Apple Quick Look |
| Model processing | GLTFLoader, GLTFExporter, USDZExporter, glTF Transform |
| UI utilities | Lucide React, QRCode.react |
| Backend | Node.js, Express, REST APIs |
| Database | MongoDB, Mongoose |
| Temporary session storage | In-memory cache or optional Redis/Valkey |
| Test hosting | Vercel frontend, Render backend |
| Planned cloud infrastructure | Amazon S3, CloudFront, Lambda, API Gateway, CloudFormation and AWS SAM |

Consult both package.json files and lockfiles for exact supported versions. Use their declared Node.js engine requirements where present.

## 4. Application workflow

```mermaid
flowchart TD
    A[Landing page] --> B[Product catalogue]
    B --> C[Virtual Experience]
    C --> D[Configure printer]
    D --> E[Review configuration]
    E --> F[View in AR]
    F --> G[Generate temporary QR]
    G --> H[Scan on mobile]
    H --> I[Detect floor and place product]
    E --> J[Save and Share]
    J --> K[Enter proposal details]
    K --> L[Preview PDF]
    L --> M[Download or share]
```

The mobile AR link opens a standalone experience rather than the complete catalogue interface. Closing the viewer should not terminate the shared QR session for other admitted devices.

## 5. System architecture

```mermaid
flowchart TD
    U[Browser] --> F[Next.js frontend]
    F --> A[Express REST API]
    A --> DB[(MongoDB)]
    A --> C[Memory or Redis session cache]
    A --> S[Model asset storage]
    S --> R[Client-side model assembly]
    R --> V[3D preview and AR]
    F --> P[Client-side PDF generation]
```

### Responsibilities

- Frontend: presentation, configuration interaction, model assembly, AR capability detection, navigation and PDF generation.
- Backend: catalogue retrieval, validation, authoritative proposal pricing, asset resolution, session issuance and admission checks.
- MongoDB: persistent catalogue, saved configurations and proposals.
- Session cache: temporary AR tokens, expiry and admitted client identifiers.
- Asset storage: base printer and accessory GLB files, plus generated GLB/USDZ assets when needed for native AR compatibility.

## 6. Project structure

Representative structure based on reported files; confirm against the current repository.

```text
DPC-Web/
├── README.md
├── backend/
│   ├── .env.example
│   ├── package.json
│   ├── assets/
│   │   └── models/
│   │       └── generated/
│   └── src/
│       ├── app.js
│       ├── server.js
│       ├── cache/
│       │   ├── arSessionCache.js
│       │   └── redisClient.js
│       ├── config/
│       ├── controllers/
│       ├── models/
│       │   └── Proposal.js
│       ├── repositories/
│       ├── routes/
│       ├── services/
│       └── validators/
└── frontend/
    ├── .env.example
    ├── next.config.mjs
    ├── package.json
    └── src/
        ├── app/
        │   ├── ar/live/[token]/
        │   ├── globals.css
        │   └── loading.js
        ├── components/
        │   ├── layout/
        │   └── three/
        ├── config/
        ├── features/
        │   ├── ar/
        │   ├── catalogue/
        │   ├── configurator/
        │   ├── landing/
        │   ├── product/
        │   ├── showroom/
        │   └── summary/
        ├── hooks/
        ├── services/
        ├── stores/
        └── utils/
```

## 7. Local development

### Prerequisites

- Git and a supported Node.js LTS release (check package engine requirements).
- npm.
- Reachable MongoDB instance and valid connection string.
- Redis/Valkey only if the Redis session provider is selected.
- Required licensed 3D assets at the configured paths.
- Compatible physical mobile device for AR tests.

### Installation (PowerShell)

Clone the authorized repository using its actual remote URL, then enter its root.

```powershell
git clone <repository-url>
cd <repository-directory>
```

In the backend:

```powershell
cd backend
npm ci
Copy-Item .env.example .env
```

Populate the backend environment file before starting the server. If no lockfile exists, use npm install instead. Review the available seed scripts with npm run; only seed an authorized development database using the confirmed script.

```powershell
npm run dev
```

In a second terminal, from the repository root:

```powershell
cd frontend
npm ci
Copy-Item .env.example .env
npm run dev
```

Populate the frontend environment file before running the development server.

| Service | Reported local address |
| --- | --- |
| Frontend | http://localhost:3000 |
| Backend | http://localhost:5000 |
| MongoDB | Configured connection URI |
| Redis | Optional configured URI |

### Production build

```powershell
cd frontend
npm run lint
npm run build
npm run start
```

For the backend, inspect package scripts with npm run and use the configured production start command. Do not run development servers in production.

## 8. Environment configuration

Copy each current .env.example and configure the actual deployment values. Earlier implementation revisions exposed additional optional settings; some were subsequently simplified. The tables below are a reference, not a replacement for the current environment schema.

### Backend

| Setting | Purpose |
| --- | --- |
| PORT | HTTP listening port (local default previously 5000). |
| MongoDB URI (check exact key) | Connection string supplied privately. |
| ALLOWED_ORIGINS | Authorized browser origins. |
| TRUST_PROXY | Explicitly scoped proxy trust, where supported. |
| REQUIRE_HTTPS | HTTPS enforcement for protected AR routes, where supported. |
| ALLOW_LOCAL_ORIGINS | Controlled local development exceptions. |
| AR_SESSION_TTL_MS | Session validity; previously 180000 ms. |
| AR_SESSION_MAX_DEVICES | Device admission cap; previously 5. |
| AR_SESSION_CACHE_PROVIDER | memory or redis. |
| AR_SESSION_CACHE_URL / REDIS_URL | Shared cache connection, where configured. |
| AR_SESSION_CACHE_KEY_PREFIX | Optional Redis key namespace. |

### Frontend

| Setting | Purpose |
| --- | --- |
| NEXT_PUBLIC_APP_URL | Public frontend origin used for share links. |
| NEXT_PUBLIC_API_URL | Public backend API origin. |
| BACKEND_INTERNAL_URL | Server-side proxy target. |
| ALLOWED_DEV_ORIGINS | Authorized development origins. |
| NEXT_PUBLIC_API_BASE_URL | Optional API override if retained in current config. |
| NEXT_PUBLIC_ASSET_BASE_URL | Optional direct asset CDN URL if retained. |

Verify the exact keys and defaults in backend/src/config/env.js, frontend/src/config/appConfig.js, frontend/next.config.mjs and the current example files. Do not add obsolete variables just because they appear here.

Only public values belong in NEXT_PUBLIC_* variables. Never commit .env files, MongoDB credentials, Redis passwords, cloud keys or proposal/AR tokens. Rebuild the frontend after changing build-time public variables.

## 9. REST API

The following contract describes reported route families. Confirm router mounts, request validators and response payloads in the current implementation. The previously used API prefix was /api/v1.

| Module | Responsibility |
| --- | --- |
| Products | Product details and technical specifications |
| Categories | Catalogue classification |
| Accessories | Compatible accessory data |
| Configurations | Validate and persist selected combinations |
| Hotspots | Component information |
| Environment | Scene/environment configuration, if enabled |
| AR | Model preparation, temporary session creation and claims |
| Proposals | Customer proposal creation and protected retrieval |
| Analytics | Supported telemetry, if enabled |

### Reported routes

| Method | Path (under API prefix) | Purpose |
| --- | --- | --- |
| POST | /ar/prepare | Resolve or prepare a configured product for AR. |
| POST | /ar/session | Issue a temporary AR session. |
| GET | /ar/:token | Retrieve AR configuration/session metadata where supported. |
| POST | /ar/:token/claim | Atomically admit or revalidate a client. |
| POST | /proposals | Validate and create a sales proposal. |
| GET | /proposals/:proposalId | Retrieve a proposal using its required access token. |

Use the actual access-token transport configured by the proposal controller. The GET AR route must not be assumed to enforce device admission unless verified; protect any device-limited operation through the claim flow.

### Illustrative configuration payload

```json
{
  "productId": "base_tu11",
  "accessoryIds": ["bp_tr12", "tray_de12"]
}
```

### Illustrative AR session response

```json
{
  "token": "<temporary-token>",
  "expiresAt": "2030-01-01T00:03:00.000Z",
  "modelURL": "<configured-model-url>"
}
```

A claim conceptually supplies a stable client identifier. Proposal creation conceptually supplies customer details, sales details, product and accessories, and quantity. Exact field names, required headers and response structures must follow the current validators and service clients; client-provided pricing must not be authoritative.

| HTTP status | Typical interpretation (verify per endpoint) |
| --- | --- |
| 200 / 201 | Successful retrieval or creation |
| 400 | Invalid request or configuration |
| 403 | Access denied, HTTPS required or device limit reached |
| 404 | Unknown resource or token |
| 410 | Known expired AR session, where expiry markers remain available |
| 5xx | Server or dependency failure |

Do not cache token-bearing API responses in a shared CDN. Provide separate API contract examples after verifying the live router and schema.

## 10. 3D processing and AR

### Product configuration

| Component ID (reported) | Description |
| --- | --- |
| base_tu11 | Base Model TU11 |
| bp_tr12 | Paper feed accessory |
| bp_tr12_variant | Alternate paper feed accessory |
| finisher_fn15 | Finisher |
| capacitor_lc10 | Large capacity accessory |
| tray_de12 | Additional tray |

The two TR12 choices are mutually exclusive. Validate accessory compatibility and deduplicate selections on both client and server.

```mermaid
flowchart TD
    A[Base GLB] --> C[Three.js assembly]
    B[Selected accessory GLBs] --> C
    C --> D[Scene optimization]
    D --> E[GLTFExporter]
    E --> F[Combined GLB Blob URL]
    F --> G[3D preview and WebXR]
    D --> H[USDZ preparation for iOS]
    G --> I[Android AR placement]
    H --> J[Apple Quick Look]
```

- Preserve configured transforms, physical dimensions and accessory placement.
- Cache parsed templates and assembled exports with bounded lifetimes.
- Keep actively referenced Blob URLs alive until released.
- Native viewers may require an externally reachable HTTPS GLB or USDZ; browser Blob URLs are not universally usable outside the browser.
- Prepare iOS assets before the user's launch gesture when necessary.
- Use a public HTTPS model URL for Android Scene Viewer fallback.
- Avoid competing AR launch controls.
- Ground the complete assembled model using its world-space bounding box and a dedicated placement root.
- Separate reticle offset from actual placement elevation, filter unsuitable surfaces and preserve scale.
- Dispose of owned GPU resources and terminate local XR rendering on exit.

## 11. AR session lifecycle

Default reported values: **180-second TTL; five admitted client identifiers per session.** These values should be confirmed against the current environment config.

```mermaid
flowchart TD
    A[Issue secure random token] --> B[Store temporary session]
    B --> C[Display QR and countdown]
    C --> D[Mobile claim]
    D --> E{Valid and capacity available?}
    E -->|Yes| F[Standalone AR experience]
    E -->|No| G[Explain access failure]
    F --> H[Local exit or retry]
    B --> I[Absolute TTL expires]
    I --> J[Reject new access and show expiry]
```

- Store session records in memory or Redis rather than permanently in MongoDB.
- Generate a fresh token for each QR session and do not extend expiry on repeated claims.
- Allow idempotent claims for the same client identifier.
- Enforce admission atomically in a shared cache.
- Use browser sessionStorage for stable per-tab client identity; blocked storage can prevent admission. This identity is not a cryptographically verified physical-device identity.
- Closing a viewer must not invalidate the shared session for other clients.
- Release newly admitted slots if asset resolution fails where supported.
- Periodic memory cleanup and token-local expiry checks remove or reject expired records; avoid a full-cache scan on each save.
- Redis TTL removes active data automatically. Short-lived expiry markers, when present, distinguish recently expired from unknown tokens.
- Memory cache is process-local and lost on restart; Redis is suitable for multiple application instances.
- Enforce expiry server-side. The client countdown is a display mechanism, not an authorization boundary.
- Native AR viewers outside the browser may continue displaying previously loaded assets after expiry. A session timeout cannot revoke assets already downloaded.

## 12. Sales proposals and PDF

```mermaid
flowchart TD
    A[Review configuration] --> B[Save and Share modal]
    B --> C[Customer and sales details]
    C --> D[Backend validation and pricing]
    D --> E[Persist proposal and access token]
    E --> F[Generate PDF in browser]
    F --> G[Preview and download]
    E --> H[Share configured experience]
```

The proposal feature includes a separate MongoDB schema, validated customer/sales fields and quantities, server-derived pricing, proposal identifiers and token-protected retrieval. The frontend generates a PDF preview using the selected configuration, optional product snapshot and QR code, then offers download or sharing.

Keep the short-lived AR session separate from the saved proposal. Proposal lifetime and access revocation depend on the implemented policy and must not be inferred from the three-minute AR TTL. Shared links may expose customer information to their holders; share only with authorized recipients.

Relevant reported files include backend/src/models/Proposal.js, proposalValidator.js, proposalRepository.js, proposalService.js, proposalController.js and proposalRoutes.js, along with frontend/src/services/proposalService.js, frontend/src/utils/proposalPdf.js and frontend/src/features/summary/SaveShareProposalModal.jsx.

## 13. Database design

Logical entities (verify actual Mongoose collection names and schema fields):

| Entity | Responsibility |
| --- | --- |
| Product | Product metadata, specifications and model references |
| Accessory | Compatibility, price and model reference |
| Category | Product grouping |
| Configuration | Saved product/accessory combination |
| Proposal | Customer/sales details, quantity, pricing and access metadata |

```mermaid
erDiagram
    CATEGORY ||--o{ PRODUCT : groups
    PRODUCT }o--o{ ACCESSORY : supports
    PRODUCT ||--o{ CONFIGURATION : configures
    CONFIGURATION }o--o{ ACCESSORY : includes
    CONFIGURATION ||--o{ PROPOSAL : references
```

The diagram is conceptual and does not imply database-enforced foreign keys or exact document references. Proposals may embed a snapshot of configuration and pricing. Apply appropriate indexes, least-privilege database access, retention policies and backups. AR session state belongs to the temporary cache, not the persistent database.

## 14. Performance optimization

- Cache versioned immutable generated model assets and use revalidation for mutable catalogue files.
- Enable ETag, range requests and appropriate content types for public static assets.
- Serve large assets directly through a CDN when configured.
- Apply glTF deduplication and pruning without changing product dimensions.
- Preload selected and likely-needed accessories; avoid unnecessary duplicate model fetches.
- Reuse parsed templates, deduplicate in-flight loads and bound caches.
- Reference-count Blob URLs and protect shared Three.js resources during active rendering/export.
- Downscale oversized mobile textures and preserve required UVs/material properties.
- Disable expensive effects where appropriate and stop background rendering during active WebXR.
- Prefetch routes and use coordinated GSAP transitions.
- Measure download, parsing, export, time to first view, AR launch latency and frame rate separately.

Historical reported profiling (not a current benchmark): an assembled model was approximately 10.14 MB with 178,301 vertices, and estimated texture VRAM was reduced from 64 MB to 16 MB in an optimization test. Reproduce measurements on the current assets and deployment before presenting them as current results.

## 15. Security and privacy

- Require HTTPS for public AR/session operations and validate proxy trust explicitly.
- Restrict CORS to approved origins; CORS is not authentication.
- Generate high-entropy random session tokens and avoid recording raw bearer tokens in logs.
- Enforce absolute expiration and admission limits in the backend cache.
- Validate all product/accessory choices, quantity and proposal fields on the server.
- Calculate authoritative proposal prices on the backend.
- Treat proposal links as bearer credentials and prevent accidental exposure in logs, analytics and referrers.
- Keep token-protected API responses private and non-cacheable; public model caching is appropriate only for assets approved for public distribution.
- Restrict access to customer information and define retention/deletion policy with the organization.
- Keep secrets in deployment secret management, not repository history or client bundles.
- Use least-privilege cloud and database credentials and monitor dependency vulnerabilities.
- Recommended additional production controls: rate limiting, audit logging without secrets, security headers, periodic access review and backups.

A temporary QR link restricts application access; it is not DRM and cannot prevent authorized users from copying a model already received.

## 16. Device compatibility

| Platform | Expected experience |
| --- | --- |
| Desktop Chrome/Edge and supported browsers | 3D configuration and QR generation |
| ARCore-supported Android Chrome | WebXR or Scene Viewer where available |
| Supported iOS Safari | Quick Look using USDZ |
| Unsupported mobile/browser | 3D preview or clear unsupported-device message |

AR requires compatible hardware, an appropriate browser/native service, camera permissions and a secure context. Device capability checks are preferable to model-name assumptions. The standalone mobile route may intentionally reject desktop browsers; desktop 3D preview remains in the main application.

## 17. Deployment

### Test environment

- Deploy frontend and backend separately using their respective project roots.
- Set the public frontend and API origins through current environment configuration.
- Configure CORS for the actual frontend origin, and verify HTTPS behind the hosting proxy.
- Confirm assets are reachable by both browser and native AR viewers.
- Use shared Redis if multiple backend replicas serve the same QR sessions.
- Keep test credentials and databases separate from production.
- Validate cold starts, mobile-network download times, QR claims and proposal retrieval after deployment.

### Planned AWS production deployment

```mermaid
flowchart TD
    U[Browser] --> C[CloudFront]
    C --> S[S3 static assets]
    C --> W[Frontend runtime if required]
    C --> A[API Gateway]
    A --> L[Lambda backend]
    L --> D[(MongoDB)]
    L --> R[Shared session cache]
    L --> S
```

- S3: versioned model and static asset storage.
- CloudFront: HTTPS delivery and caching, with protected API responses excluded from public caching.
- API Gateway and Lambda: adapt Express routes to serverless execution.
- AWS SAM and CloudFormation: infrastructure-as-code and repeatable deployments.
- MongoDB: persistent data service with appropriate network connectivity.
- Redis/Valkey: shared ephemeral cache when required across Lambda invocations.

A Next.js application using server-rendered or dynamic routes cannot automatically be hosted as a static S3 export. Confirm static export compatibility or provision an appropriate Next.js runtime. Lambda local filesystem and process memory are not reliable shared storage; move durable generated AR assets to S3 and use a shared cache for sessions. Evaluate timeouts and memory for model generation.

Once an approved SAM template exists, a typical deployment workflow is:

```bash
sam validate
sam build
sam deploy --guided
```

These commands are illustrative until the infrastructure template and deployment permissions are confirmed. Configure private origins, IAM, monitoring, CORS, asset MIME types and appropriate cache policies before production rollout.

## 18. Application screenshots

Add approved, anonymized screenshots under docs/screenshots/ and then embed them with relative Markdown image links. No screenshots were supplied for this README, so the following is a capture checklist rather than broken image references.

| Suggested filename | Screen |
| --- | --- |
| landing.png | Landing page |
| catalogue.png | Product catalogue |
| virtual-experience.png | Interactive 3D experience |
| configurator.png | Accessory configuration |
| review.png | Configuration summary |
| ar-qr.png | Desktop QR generation |
| ar-mobile.png | Mobile AR floor placement |
| proposal-modal.png | Save and Share modal |
| proposal-pdf.png | PDF preview |
| responsive-mobile.png | Responsive mobile layout |

Example embedding syntax, after adding the real file:

```markdown
![Product configurator](docs/screenshots/configurator.png)
```

Remove customer details, live QR tokens and internal infrastructure identifiers from screenshots.

## 19. Testing and validation

### Automated checks

```powershell
cd frontend
npm run lint
npm run build
cd ../backend
node --check src/app.js
node --check src/server.js
npm run
```

Run the repository's actual test scripts if available. Syntax checks and successful builds do not replace integration or device tests.

### Regression checklist

- [ ] Catalogue retrieval and asset availability.
- [ ] Exclusive TR12 selection and compatible accessory assembly.
- [ ] Review pricing and proposal quantity validation.
- [ ] Proposal creation, authorized retrieval and invalid-token rejection.
- [ ] PDF rendering, preview, download and QR link correctness.
- [ ] Unique AR tokens for identical configurations.
- [ ] Repeated claims from the same client remain idempotent.
- [ ] Concurrent admission respects the configured cap; an extra client is rejected.
- [ ] Expiration cannot be extended by a claim.
- [ ] Closing one viewer does not terminate other clients.
- [ ] Memory cleanup and Redis TTL/atomic claim behavior.
- [ ] Cache eviction does not invalidate active Blob URLs or XR resources.
- [ ] HTTPS/proxy spoofing and CORS checks.
- [ ] Android physical-device floor grounding, rotation, reposition and exit.
- [ ] iOS physical-device Quick Look launch and return.
- [ ] Unsupported-device and blocked-storage fallback.
- [ ] Mobile bottom sheets, accessibility and navigation.
- [ ] First-load and repeat-load performance on deployed servers.

Historical reports indicate frontend lint/build and several backend regression checks passed. No tests were rerun for this document; verify the current commit and record actual results before release.

## 20. Troubleshooting

| Issue | Checks |
| --- | --- |
| MongoDB connection failed | Verify URI scheme, credentials, network access and current environment key. |
| Model fails to load | Check asset URL, file existence, CORS, content type and browser network logs. |
| Slow first model load | Measure backend cold start, TTFB, download size, decompression and GLB parsing separately. |
| QR expires immediately | Verify absolute timestamps, session provider, claim response, deployment origins and backend logs without raw tokens. |
| AR launch unavailable | Confirm HTTPS, browser support, camera permissions and ARCore/Quick Look availability. |
| Android model floats | Inspect model bounds, placement root, reference space, hit-test surface and reticle/placement offsets. Test on a supported physical device. |
| Device limit reached | Check stable sessionStorage identity and actual admitted clients; generate a new QR only when appropriate. |
| Browser storage required | Enable supported browser storage or open the link in a compatible browser. |
| Proposal access denied | Verify proposal identifier and correct protected access link. |
| API proxy loop | Verify that the backend proxy target is not the frontend's own public route. |
| Git LF/CRLF warnings | Review repository line-ending policy; warnings alone do not establish a code error. |

## 21. Known limitations

- Native AR availability depends on hardware, browser and installed AR services.
- First model downloads remain dependent on asset sizes and connection speed.
- Surface detection depends on lighting, tracking and floor visibility; strict filters can reject valid surfaces.
- In-memory sessions disappear on process restart and do not span replicas.
- Browser client identifiers are not equivalent to verified physical-device identities.
- Native viewers and downloaded files cannot be remotely revoked by an expired browser session.
- Asset format/compression choices must remain compatible with native viewers.
- Physical-device testing is required to confirm mobile AR behavior.
- AWS deployment and operational readiness remain subject to infrastructure validation.

## 22. Future enhancements

- Implement and validate AWS serverless deployment with infrastructure-as-code.
- Benchmark compatible geometry and texture compression.
- Expand printer and accessory catalogue.
- Add authorized proposal management and access revocation.
- Strengthen role-based access and privacy controls.
- Add automated API, UI and AR lifecycle regression coverage.
- Add observability for asset delivery, cold starts and session failures.
- Improve real-device performance monitoring and accessibility.

## 23. Contributing, ownership and licensing

### Development workflow

1. Create a branch from the approved integration branch.
2. Make scoped changes and keep unrelated changes separate.
3. Run relevant lint, build, syntax and integration tests.
4. Review staged files and ensure secrets are not included.
5. Use descriptive Conventional Commit messages such as feat(ar), fix(backend), perf(3d), or docs.
6. Submit a pull request using the organization's review and deployment process.

```bash
git status
git diff --check
git diff --cached --stat
```

### Maintainers and license

Add authorized maintainer names and contact details before publishing. No license is asserted by this document. Confirm company policy, intellectual-property ownership and approved distribution of source code, SHARP branding, models, screenshots and proposal templates. Third-party libraries retain their respective licenses. Do not redistribute proprietary assets or customer information without authorization.

---

**DPC-Web — Interactive product exploration, configuration, augmented reality and sales proposal generation.**
