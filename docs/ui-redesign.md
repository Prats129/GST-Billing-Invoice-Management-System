# GST Billing UI redesign

## Run both apps

From the repository root in PowerShell, load the pinned Node and pnpm versions with `& ./scripts/Use-ProjectToolchain.ps1`. Start the configured development database with `pnpm db:up`. Run `pnpm dev` for Billing at `http://127.0.0.1:5173`. In another terminal, load the same toolchain and run `pnpm dev:admin` for Platform Admin at `http://127.0.0.1:5174`. Platform Admin uses its own owner account and MFA. See [the Platform Admin guide](platform-admin.md) for first-time setup and [the project handoff](ui-redesign-project-handoff.md) for deployment boundaries.

## Design and component conventions

- `packages/ui/src/design.css` owns shared typography, spacing, semantic colors, forms, tables, navigation, focus rings and dialogs. Import it before the app stylesheet. Dark page, navigation, card, table header, dialog and input colors use equal red, green and blue values. Color accents belong to actions, selection and informative states.
- Billing keeps its per-account light, dark and system modes and teal, blue and violet accents. Platform Admin follows the operating system and uses blue. The shared receipt mark and outline icons live in `packages/ui/src/Brand.tsx`.
- Billing keeps workspace navigation, business forms and invoice rules in separate stylesheets. Overview actions respect access and the setup checklist stays collapsed until requested. Invoices use a shared list with page-level filters. Draft editing groups delivery and GST fields, line adjustments and the review summary. The phone summary is a native modal inside the same form, so both layouts submit the same fields. Draft and issued A4 output still use the invoice renderer.
- Platform Admin groups onboarding, commercial records, licensing and activity on each organization’s existing routes. The license navigation jumps to request, external signing, import and application or delivery. Authority over sequences, signatures and application still lives in the existing issuer and API workflows.
- Status labels describe what the system has observed. A recorded agreement or imported grant does not imply active access. Delivery records and operator confirmation remain distinct from live installation.
- The shared notification host follows the active dialog. Success cards let underlying controls receive pointer input. Warnings and errors retain their recovery and dismiss actions.
- The Windows launcher changes are limited to the task picker’s accessible name and initial instructions. Its signing, elevation and maintenance actions use the existing implementation.

## Review locally

Synthetic Chrome captures from before and after implementation are under `.local/astra17/before` and `.local/astra17/after`. The local evidence includes widths of 390, 768, 1366, 1440 and 1920 pixels. The separate Playwright screenshots and A4 pagination sample are in `test-results`.

Review the representative Billing invoice, Billing overview and Platform Admin license screens first. Follow with customer and catalog directories, business settings, Admin Operations and account security. Check narrow layouts without zoom, then repeat in dark mode. The app settings control Billing appearance. The browser or operating system controls Platform Admin appearance.

Invoice numbering, calculations, issuance blockers, permission enforcement, A4 output and license verification use the existing application paths. This release uses the existing schema, deployment configuration and dependencies.

## Verification

- The production workspace build, TypeScript checks, lint, formatting and all 326 unit tests passed.
- Chrome captured both apps at desktop, tablet and phone widths. The Billing contrast test covers its three accents in light and dark modes. The Admin test checks that its dark page, navigation and card backgrounds are neutral and that mobile navigation fits the viewport.
- Billing browser coverage includes authentication, role and appearance changes, directories, draft preservation, calculations, issuance, credit and debit adjustment drafts, read-only access and multi-page A4 printing. The Admin workflows cover MFA, onboarding, agreements, receipts, license requests and delivery, operation history and reauthentication.
- All 20 browser tests passed in the final sequential Chrome run. An earlier run timed out waiting for the wrong-password response during Admin reauthentication. The isolated Admin rerun and final full run both passed that assertion and verified a single successful password change.
- The integration run passed 102 tests, including backup and restore. The opt-in offline database initialization test passed separately against a fresh PostgreSQL container, for 103 total.
- The Windows launcher compiled and passed off-screen form, path, argument and signature rejection checks. Installation, reboot, recovery and LAN behavior on a Windows host remain pending.

To reproduce the browser and integration checks, build with `pnpm build` and point `TEST_DATABASE_ADMIN_URL` at a disposable PostgreSQL server. Run `pnpm test:e2e` and `pnpm test:integration`. The backup and restore integration tests use `TEST_BACKUP_DOCKER_CONTAINER` for the disposable container with PostgreSQL tools. Set `BROWSER_PATH` if using a local Chrome installation.
