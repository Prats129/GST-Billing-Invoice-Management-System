# GST Billing UI redesign brief

GST Billing serves Indian small businesses through a shared Billing App. SaaS
organizations use a hosted deployment. Offline customers run the same billing
workflows on a Windows host, with browser access from the host or authorized
LAN clients. Each edition has its own identities. The product has three
interfaces with separate responsibilities.

| Interface                | Audience                         | Current scope                                                                                                                                                     |
| ------------------------ | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Billing                  | Business owners and staff        | GST setup, customers, catalog, invoices, printing, team permissions and personal settings                                                                         |
| Platform Admin           | The single publisher owner       | Online and offline organization directory, onboarding, software agreements and receipts, license handoffs, SaaS operations and diagnostics                        |
| Windows Setup & Recovery | Authorized offline host operator | Fixed tasks for installation, license installation, backup, update, HTTPS certificate replacement, repair, interrupted recovery and uninstall that preserves data |

## Billing experience

The desktop shell has a collapsible sidebar for Overview, Invoices, Customers
and Catalog. Business settings groups the business profile, members, roles and
activity. The header shows the breadcrumb, active organization and access
refresh. The account menu opens Security, System status and Appearance or
signs out. Mobile uses a navigation drawer. Billing saves light, dark or
system mode and the selected accent on the user's account.

An owner signs in, completes any required security setup, confirms the business
GST profile and configures customers and catalog items. Catalog tax review is
a separately authorized action against a saved, dated classification. The
checklist guides users to the screens they have permission to access.

An invoice starts with a customer, issue and supply dates, delivery and supply
details, catalog lines, quantities and optional discounts, notes and terms.
The backend calculates and validates the preview. Users save a draft and
calculate a fresh preview before finalizing. Finalization assigns the official
number and saves an immutable financial and print snapshot. Keep version
conflicts, permissions, read-only states and issuance blockers visible at the
point of action. A4 printing uses the browser and the versioned saved renderer.
Drafts must remain visibly identified on printouts.

Ordinary domestic invoice issuance is available within the approved scope when
e-invoicing is genuinely assessed as unnecessary and the remaining checks pass.
Unknown or required e-invoice applicability blocks issuance. IRP integration,
issuing credit/debit notes and cancelling issued documents remain outside the
current release. Correction drafts and draft discard have separate workflows.

Preserve stable hash routes such as `#/invoices/<id>`, `#/customers/<id>` and
`#/catalog/<id>`, refresh and browser history. Record access still depends on
the current organization and permissions. Preserve unsaved edits when users
open settings or resolve an error.

## Platform Admin experience

The publisher signs in with separate credentials and mandatory MFA.
Overview summarizes organizations, recorded expiring grants, balances and
operations that need attention. Organizations has edition and lifecycle filters,
a two-step registration form, and detail tabs for Overview, Subscription,
Payments, Licenses and Activity. The full commercial checklist appears on the
organization Overview. Preserve stable organization and operation URLs.

- **Online onboarding.** Register or verify and link an existing organization.
  Follow a new provisioning operation to completion. Verify hosted status and
  generate a private, one-time owner setup link valid for 24 hours. The
  publisher shares the link. Recipients set up their accounts in Billing.
- **Offline registration.** Record an existing runtime organization and
  installation identity, optionally from a registration descriptor. Installation
  and license delivery remain local to the customer host.
- **Commercial records.** Record terms, INR amounts and actual full or partial
  receipts. Linked adjustments and reasoned voids preserve the history. These
  payments concern the publisher's software agreements. Billing has no
  customer invoice payment tracking.
- **Licenses.** Review and freeze a request, export it for external signing,
  verify the returned grant, then explicitly apply it online or deliver it for
  offline installation. Agreement, receipt, signed grant, application, delivery
  and reported installation are distinct states.
- **Operations.** Show pending, running, retryable, conflict and completed
  clearly. Reconcile lost responses using the existing operation and receipt.
  Hosted status and backups show timestamped observations. The browser displays
  sanitized reports. Host tools execute backups and restores.

Time-limited access becomes read-only immediately on expiry. SaaS write pauses
also preserve authorized reads and printing. Resume removes the manual pause.
Perpetual offline billing survives maintenance expiry. An offline update
requires active maintenance for every organization on that installation.

## Boundaries for the redesign

- Keep Billing and Platform Admin authentication, data and permissions isolated.
  Preserve protected ownership, delegation, MFA, fresh confirmation and recovery.
- Preserve exact calculation, numbering, historical rendering, release checks
  and operation identity. Model pending and unknown outcomes explicitly.
- Use compact spacing, clear task groups, restrained accent colors and
  visible contextual error, warning and success feedback. Preserve keyboard
  access, focus, readable contrast, mobile layouts and visible feedback in dialogs.
- Use synthetic data for screenshots and prototypes. Keep signing keys and setup
  links private. Privileged host tasks stay in the Windows or operator tools.
- Treat inventory, customer invoice payment tracking, automatic charging,
  cloud/offline synchronization, statutory filing and a built-in PDF service
  as outside current scope. Browser printing supports the browser's Save as PDF.
- The native launcher has local implementation and internal signing tools.
  Trusted Windows installation, reboot, LAN and recovery acceptance remain
  postponed. SaaS provider deployment and production signing are release work.

## Repository and launch commands

| Location                                                                     | Responsibility                                                       |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `apps/web/src`                                                               | Billing React shell, business forms, invoices and themes             |
| `apps/admin/src`                                                             | Platform Admin React shell, organization workflows and operations    |
| `packages/ui/src`                                                            | Shared notification and JSON file helpers                            |
| `apps/api`, `apps/admin-api`                                                 | Separate NestJS APIs and PostgreSQL data access                      |
| `packages/contracts`, `packages/billing-engine`, `packages/invoice-renderer` | Shared validation, deterministic calculation and versioned A4 output |
| `apps/windows-installer/launcher`                                            | Native Windows operator interface                                    |
| `tests/browser`                                                              | Billing and Platform Admin browser regressions                       |

Use the pinned toolchain and existing setup guide. Billing starts with
`pnpm dev` at `http://127.0.0.1:5173`. Platform Admin starts with
`pnpm dev:admin` at `http://127.0.0.1:5174` after separate database and owner
setup. Use the configured origin. Both browser apps use same-origin APIs through
their respective local proxies.

## Prompt to give Astra

> Read this brief and inspect the existing app routes and screens. Propose the
> Billing and Platform Admin information architecture, then show desktop and
> mobile designs for their major workflows. Treat the native launcher as its
> own interface. Include loading, empty, restricted, read-only, failed and
> pending states. Use a consistent visual system with compact spacing and
> accessible interaction. Preserve existing behavior and call out any proposal
> that would require a product or API change. Establish an implementation
> sequence and identify the browser tests that protect each workflow.

See [daily workflows](daily-workflows.md), [Platform Admin](platform-admin.md),
[invoice scope](phase-5.md), [guided setup](guided-setup.md),
[Windows maintenance](windows-maintenance.md) and
[release gaps](phase-6-release-gaps.md) for detailed rules and runbooks.
