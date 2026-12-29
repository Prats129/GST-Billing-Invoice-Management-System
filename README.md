# GST Billing

GST Billing helps businesses in India manage customers and products, calculate GST,
and prepare, issue, and print invoices. It includes a hosted edition and an offline
Windows edition that runs the Billing workspace and database on the customer’s host.

## Billing workspace

A business sets up its GST details and tax classifications, adds customers and items,
then reviews the calculation before issuing an eligible invoice. Issued documents
retain their original values and can be printed in an A4 layout. Team permissions
control who can view, edit, and issue documents.

![Billing invoice editor with customer and supply details, line items, and a summary panel](docs/screenshots/billing-invoice.png)

## Platform Admin

The software provider uses a separate MFA-protected portal to onboard organizations,
record software agreements and receipts, and track signed licenses. Online owners
join through a setup link. Offline organizations are registered after local setup,
and their signed licenses are delivered for local installation.

![Platform Admin organization registration form for an existing Windows installation](docs/screenshots/platform-admin.png)

## Windows Setup & Recovery

The Windows utility guides the host operator through installation, backups, updates,
and recovery. Production signing and full Windows host and LAN acceptance remain pending.

## Tech stack

| Area                    | Tools and what they do                                                                                                                                      |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend                | **React, TypeScript, and Vite** power the Billing and Platform Admin browser apps.                                                                          |
| Backend                 | **Node.js and NestJS** run separate APIs for Billing and Platform Admin. **Zod** validates data at API boundaries, and **OpenAPI** documents the endpoints. |
| Database                | **PostgreSQL** stores Billing and Platform Admin data in separate databases. **Drizzle ORM** defines the Billing schema and supports its migrations.        |
| Authentication          | **Argon2id** hashes passwords, and **OTPAuth** supports time-based codes for two-factor sign-in.                                                            |
| Windows tooling         | A **C# Windows Forms** launcher guides installation and maintenance tasks backed by **PowerShell**.                                                         |
| Development and testing | **pnpm workspaces** manage the apps and shared packages. **Vitest** runs unit and integration tests, and **Playwright** exercises browser workflows in CI.  |

## Engineering highlights

- **Billing integrity.** Decimal-safe GST calculations, transactional invoice numbering, and immutable issued invoice snapshots.
- **Access boundaries.** Separate Billing and Platform Admin authentication and databases, tenant-level permissions, and signing keys kept outside the portal.
- **Operations.** Guided local setup, encrypted backups, and signed offline release tooling.

Supported domestic invoices can be issued when the configured permissions and
compliance checks pass. E-invoice submission through an Invoice Registration
Portal is outside the current release scope.

## Developer setup

Developers with source access can use the [development setup guide](docs/development-setup.md)
to run both apps with the pinned Node and pnpm versions and a local PostgreSQL
instance. See the [architecture](docs/architecture.md) for the project structure and
[verification record](docs/review-coverage.md) for test results and release limits.

## Source access and licensing

The project source is proprietary. Contact the owner for source review access or
permission to use the software. See the [license notice](LICENSE) for the terms
and how they apply to earlier MIT versions.
