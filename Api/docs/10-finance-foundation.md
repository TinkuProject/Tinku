# Finance: current contracts and operations

## Responsibilities

- `services/finance/pricing.service.ts` obtains the authoritative quote from PostgreSQL and normalizes BOB into integer minor units.
- `finance_quote` captures price, product name, Tinkus and subscription months together. Manual payments and Stripe use the same offer.
- `finance_apply_entitlements` applies benefits inside the same transaction that approves the payment and request. Manual and Stripe wrappers retain their separate authorization requirements.
- `services/finance/payment-lifecycle.service.ts` coordinates closing a payment and its pending request. Gateway payments require provider confirmation first.
- `services/finance/entitlements.service.ts` shares subscription eligibility and the PostgreSQL month calculation.

## Deployment

Migration `0035_finance_terms_and_lifecycle.sql` must run before the new API starts. The existing release includes migrations and its normal deployment runner applies them. Do not edit migrations already applied to a database.

For an existing local database, run `npm --prefix Api run db:migrate` before starting development. A freshly initialized database also requires the migration step. The migration role needs the same function-ownership privileges as the existing PostgreSQL migrations.

The migration also releases pending requests whose payments were already closed. It preserves existing reviewer/comment information and does not rewrite completed financial history.

The current endpoints remain available. Installed mobile clients can submit payments and requests in either one operation or two operations. An unbound payment cannot be approved without validating its target and amount. A mismatch returns HTTP 409; refresh the offer and reconcile any transfer already made before creating another payment.

## Captured conditions and legacy payments

`payments.commercial_snapshot` contains server-generated conditions. Neither the public payment schema nor its update schema accepts this field. Once captured, monetary conditions and product benefits cannot be changed.

New one-operation payments capture the offer when the payment is created. Two-operation clients bind it when the request is created. Subsequent catalogue changes do not affect an already bound purchase.

Completed legacy payments retain a null snapshot: their original benefits cannot be inferred from today's catalogue. Existing pending payments without a snapshot are validated against the current offer at binding/approval and explicitly tagged `legacy_or_unbound_payment`. If their amount no longer matches, approval is blocked for reconciliation. Do not modify the catalogue or invent historical values to force approval; use the bank/Stripe records and the original agreed offer to resolve the payment under an audited procedure.

The `upgrade_to_partner` setting retains its existing meaning for payment approval: the Tinkus bonus accompanying the partner purchase. This change does not reinterpret it as a BOB price.

## Private payment proofs

New proofs are uploaded with private object ACLs. Authenticated owners and administrators receive signed links valid for 15 minutes through the existing media endpoints. Refresh the media endpoint to obtain a new link. Only canonical bucket URLs are stored in the database.

Existing public objects require an explicit storage operation. On the server, with the existing API environment loaded and after installing the release dependencies:

```bash
npm run storage:privatize-payments
npm run storage:privatize-payments -- --apply
```

The first command is read-only. The second removes public per-object ACLs under the `payment/` prefix and for referenced proof objects. It is idempotent and fails on an error; rerun after resolving the cause. Bucket-wide public IAM grants and uniform bucket-level access require a separate storage configuration review: private object ACLs cannot override bucket-wide public access. The script checks these conditions before proceeding.

The production release contains compiled scripts under `dist/scripts`. Use the release command documented in `package.json`; no source checkout or `ts-node` is required on the VPS.

## Compatibility

- Stripe confirms signature, amount, currency and metadata before invoking approval; the SQL provider wrapper additionally requires system context and an active administrative reviewer.
- Requests already approved return without applying benefits again.
- Cancellation and approval lock the payment before the request, preventing a local cancellation from overwriting an approval.
- Only the system can expire a gateway initialization without a stored provider reference. That initialization has never returned a client secret; referenced gateway payments always require provider confirmation.
- Coin purchases now use the existing `purchase` ledger type. Dashboard totals also recognize legacy `reward` entries associated with approved coin purchases.
- The activity response preserves cancelled/failed/expired payment states. App retains their original state code for round trips and presentation while keeping its legacy approval projection compatible.
- Financial enums and commercial conditions are shared through the client adaptation described below.

## Shared contracts and clients

`contracts/finance/openapi.json` is the versioned source for financial enums and commercial conditions. Its dependency-free generator produces the API Zod schemas/TypeScript types, Dart enums/`CommercialTerms` model, and Web constants, snapshot reader and status helpers. These generated files are committed so production releases need no root workspace installation or generation step.

From the repository root:

```bash
npm run contracts:generate
npm run contracts:check
```

Edit the OpenAPI source and generator when evolving the contract; do not manually edit generated files. CI checks synchronization before selecting project jobs. This is the financial subset of the API contract, not a generated SDK for every endpoint.

The authenticated `GET /payments/quote?type=coin_purchase&targetId=...` endpoint returns current conditions. Subscription quotes also require a target; partner quotes use `type=partner_upgrade` without one. Quotes are informational and do not reserve a price. `expected_terms` is optional on manual and Stripe creation for older-client compatibility. New clients send it so the API checks amount, currency, product, label and benefits before creating a payment. Capture timestamps and source tags are not compared as commercial values. A conflict must be reconciled if a bank transfer already occurred; it must not silently initiate another transfer.

App's `PurchaseCheckoutController` handles coins, subscriptions and partner registration. It checks the displayed offer against API conditions, prevents simultaneous submissions, sends proof/payment/request together, and retains quote and idempotency identity across retries within the screen. A confirmed cancellation allows a new Stripe attempt; an ambiguous network failure retains the existing identity. Closing or restarting the app does not currently persist a draft or its identity; server-side recovery and a persisted attempt store remain follow-up work before unattended financial flows.

Stripe now uses the same authenticated HTTP path as other App services. A 401 can refresh the session once and reconstruct a multipart request if needed. Network timeouts are not blindly retried as writes. Gateway retries can recover an approved payment without opening another payment sheet. UI confirmation says the payment was sent; backend approval and benefit crediting remain the webhook's responsibility.

Web services delegate tokens/refresh to `sessionManager` without local prechecks that would reject a refresh-only session. A transient refresh failure raises a recoverable error instead of returning a misleading 401 that would make UserContext erase the session. Authenticated fetches are restricted to the configured API origin/base path and reject redirects. Payment review displays the payment's full terminal status and its captured conditions; request approval status remains a separate concept.

## Operational requirements

Local development requires applying pending migrations with `npm --prefix Api run db:migrate`; their state is specific to each database. CI and the deployment runner check migrations as part of their respective workflows. Production storage permissions must also be reviewed using the proof-privatization commands above. API authorization and signed URLs cannot make an object private if the bucket grants public read access.

Use `npm run contracts:check` from the root to check generated files. API build, Web lint/build and App static analysis check compilation and code consistency. Approval, rejection, cancellation, repeated requests, concurrent approvals, changed catalogues and legacy clients also require functional checks in an isolated migrated database. Provider behavior requires its sandbox; compilation and SQL parsing do not establish runtime correctness.

## Current scope and limitations

- The shared contract defines financial enums and `CommercialTerms`. The generator does not generate form layouts, complete REST clients, business models or every financial request/response.
- App and Web keep their existing internal structures. Their widgets/components, file selectors, image compression and form state use their own platform tools. Upload rules are generated from `contracts/media/policy.json`; business input rules and field labels come from `contracts/business/openapi.json`. Form layouts are still defined per platform. See [shared contracts](../../contracts/README.md) and [monorepo form maintenance](01-architecture.md#formularios-y-mantenimiento-en-el-monorepo).
- Checkout attempt identities and quotes survive retries within the screen. They are not persisted for recovery after closing or restarting the App.
- Proof links expire; consumers must request media again to obtain a fresh link. Catalogue media reads in the purchase controllers are still made per item.
- Web still stores access/refresh tokens in localStorage and its CSP does not restrict script execution. An HttpOnly-cookie/session design needs corresponding CSRF/CORS controls; a script policy must account for the current Next.js build. References: [OWASP HTML5 security](https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html), [OWASP CSP](https://cheatsheetseries.owasp.org/cheatsheets/Content_Security_Policy_Cheat_Sheet.html).
- Proof reuse and bank transaction reconciliation need provider-backed identifiers and audited handling. Fiscal documents and bank compliance requirements are not implemented by the current payment module.
