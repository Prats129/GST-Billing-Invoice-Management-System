import type { Detail } from './types.js';
import { Form, Field, Table } from './components.js';
import { api, requestKey, money, download, PlatformApiError } from './api.js';
import { value, iso, now, localDateTime } from './forms.js';
import { entitlementClaimsSchema, licenseHandoffSchema } from '@gst/contracts';
import { GrantImport } from './GrantImport.js';
import { useRef } from 'react';
import type { EntitlementClaims } from '@gst/contracts';
export function LicensePanel({
  detail,
  busy,
  mark,
  save,
  run,
}: {
  detail: Detail;
  busy: boolean;
  mark: (v: boolean, source?: string) => void;
  save: (p: string, b: unknown) => Promise<unknown>;
  run: (action: () => Promise<unknown>) => Promise<unknown>;
}) {
  const org = detail.organization,
    base = 'organizations/' + org.id,
    latest = detail.grants[0];
  const balance = detail.commercialSummary?.outstandingPaise;
  const pendingRequest = useRef<{
    key: string;
    claims: EntitlementClaims;
  } | null>(null);
  const balanceLabel =
    balance === undefined
      ? 'Unavailable — refresh the organization'
      : money(balance);
  return (
    <>
      <nav className="card" aria-label="License workflow">
        <div className="section-heading">
          <div>
            <h2>License management</h2>
            <p>
              Outstanding agreement balance <strong>{balanceLabel}</strong>
            </p>
          </div>
        </div>
        <ol className="license-steps">
          {[
            ['license-request', 'Prepare request'],
            ['license-signing', 'External signing'],
            ['license-import', 'Import grant'],
            [
              'license-grants',
              org.edition === 'saas' ? 'Apply & verify' : 'Deliver offline',
            ],
          ].map(([target, label]) => (
            <li key={target}>
              <button
                type="button"
                className="button-quiet"
                onClick={() => document.getElementById(target!)?.focus()}
              >
                {label}
              </button>
            </li>
          ))}
        </ol>
      </nav>
      <Form
        id="license-request"
        title="Prepare immutable signing request"
        submit="Prepare request"
        busy={busy || balance === undefined}
        dirty={mark}
        onSave={(d) =>
          run(async () => {
            if (value(d, 'kind') === 'subscription' && !value(d, 'expiresAt'))
              throw new Error(
                'Choose an expiry date for this subscription before preparing the request.',
              );
            const start = iso(d, 'startsAt'),
              kind = value(d, 'kind'),
              key = requestKey(),
              claims =
                pendingRequest.current?.key === key
                  ? pendingRequest.current.claims
                  : {
                      version: 1,
                      entitlementId: crypto.randomUUID(),
                      organizationId: org.runtime_id,
                      edition: org.edition,
                      installationId: org.installation_id,
                      sequence: (latest?.sequence ?? 0) + 1,
                      issuedAt: new Date().toISOString(),
                      startsAt: start,
                      kind,
                      expiresAt:
                        kind === 'perpetual'
                          ? null
                          : kind === 'trial'
                            ? new Date(
                                Date.parse(start) + 14 * 86400000,
                              ).toISOString()
                            : iso(d, 'expiresAt'),
                      maintenanceUntil: value(d, 'maintenanceUntil')
                        ? iso(d, 'maintenanceUntil')
                        : null,
                    };
            const approved = entitlementClaimsSchema.safeParse(claims);
            if (!approved.success)
              throw new Error(
                'Review the entitlement type and dates: ' +
                  approved.error.issues
                    .map((issue) => issue.message)
                    .join('; '),
              );
            pendingRequest.current = { key, claims: approved.data };
            if (
              !confirm(
                'Freeze sequence ' +
                  claims.sequence +
                  ' (' +
                  claims.kind +
                  ') for ' +
                  claims.organizationId +
                  '? Starts ' +
                  claims.startsAt +
                  '; expires ' +
                  (claims.expiresAt ?? 'never') +
                  '; maintenance ' +
                  (claims.maintenanceUntil ?? 'none') +
                  '. Outstanding balance ' +
                  balanceLabel +
                  '. This does not activate access.',
              )
            )
              throw new PlatformApiError(
                0,
                'REQUEST_CANCELLED',
                'License request cancelled. Your entries were preserved.',
              );
            await api(base + '/license-requests', {
              claims: approved.data,
              requestKey: key,
            });
            pendingRequest.current = null;
          })
        }
      >
        <p>
          Reconcile the authoritative publisher history first. Review the
          agreement balance before preparing a grant. Dates use your browser’s
          local timezone ({Intl.DateTimeFormat().resolvedOptions().timeZone})
          and are stored as UTC.
        </p>
        <div className="grid">
          <Field label="Entitlement type" name="kind">
            <option>subscription</option>
            {!latest && <option>trial</option>}
            {org.edition === 'offline' && <option>perpetual</option>}
          </Field>
          <Field
            label="Starts at"
            name="startsAt"
            type="datetime-local"
            defaultValue={now()}
          />
          <Field
            label="Expires at (subscription only)"
            name="expiresAt"
            type="datetime-local"
            required={false}
          />
          <Field
            label="Maintenance until (optional)"
            name="maintenanceUntil"
            type="datetime-local"
            required={false}
          />
        </div>
      </Form>
      <section
        className="card license-anchor"
        id="license-signing"
        tabIndex={-1}
      >
        <h2>Signing requests</h2>
        {!detail.requests.length && (
          <p className="muted">
            Prepare a request to export it for external signing.
          </p>
        )}
        {detail.requests.map((r) => (
          <div className="grant" key={r.id}>
            <strong>Request {r.id}</strong>
            <span>
              Sequence {r.claims.sequence} · {r.claims.kind} ·{' '}
              {r.claims.startsAt}
            </span>
            <button
              onClick={() =>
                download(
                  'license-request-' + r.id + '.json',
                  licenseHandoffSchema.parse({
                    format: 'gst-license-request',
                    version: 1,
                    requestId: r.id,
                    claims: r.claims,
                    predecessor: r.predecessor,
                  }),
                )
              }
            >
              Export signing handoff
            </button>
            <p className="muted">
              One package for external signing. It does not assign an
              authoritative sequence or contain a private key; the publisher
              register must still approve it.
            </p>
            <button
              onClick={() =>
                download('approved-claims-' + r.id + '.json', r.claims)
              }
            >
              Export claims for issuer CLI
            </button>
            {r.predecessor && (
              <button
                onClick={() => download('previous-grant.json', r.predecessor)}
              >
                Export predecessor
              </button>
            )}
          </div>
        ))}
      </section>
      <GrantImport detail={detail} busy={busy} mark={mark} save={save} />
      <section
        className="card license-anchor"
        id="license-grants"
        tabIndex={-1}
      >
        <h2>Grant history</h2>
        {org.edition === 'saas' && (
          <p>
            Apply a verified grant explicitly for hosted access. Check the
            operation receipt to confirm application.
          </p>
        )}
        {org.edition === 'offline' && (
          <p>
            Use the signed download for local installation. Handoff reports are
            operator records.
          </p>
        )}
        {!detail.grants.length && (
          <p className="muted">No signed grants have been imported.</p>
        )}
        {detail.grants.map((g) => (
          <div className="grant" key={g.id}>
            <strong>
              Sequence {g.sequence} · {g.claims.kind}
            </strong>
            <span>
              Valid {localDateTime(g.claims.startsAt)} →{' '}
              {g.claims.expiresAt
                ? localDateTime(g.claims.expiresAt)
                : 'Perpetual'}
            </span>
            <span>Maintenance: {g.claims.maintenanceUntil ?? 'none'}</span>
            <button
              onClick={() =>
                download('signed-grant-' + g.sequence + '.json', g.envelope)
              }
            >
              Download signed grant
            </button>
            {org.edition === 'saas' && g.id === latest?.id && (
              <button
                disabled={busy}
                onClick={() => {
                  if (
                    !confirm(
                      'Apply sequence ' +
                        g.sequence +
                        ' now? It replaces the current grant. Starts ' +
                        g.claims.startsAt +
                        '; expires ' +
                        (g.claims.expiresAt ?? 'never') +
                        '. A future or expired grant makes business changes read-only.',
                    )
                  )
                    return;
                  void save(base + '/apply', {
                    grantId: g.id,
                    requestKey: requestKey(),
                  }).catch(() => {});
                }}
              >
                Apply approved grant
              </button>
            )}
          </div>
        ))}
        <Table rows={detail.delivery} />
      </section>
      {org.edition === 'offline' && (
        <Form
          title="Record offline handoff"
          busy={busy}
          dirty={mark}
          onSave={(d) =>
            save(base + '/delivery', {
              grantId: value(d, 'grantId'),
              state: value(d, 'state'),
              note: value(d, 'note'),
              requestKey: requestKey(),
            })
          }
        >
          <Field label="Grant" name="grantId">
            <option value="">Choose grant</option>
            {detail.grants.map((g) => (
              <option key={g.id} value={g.id}>
                Sequence {g.sequence}
              </option>
            ))}
          </Field>
          <Field label="Report" name="state">
            <option value="delivery_recorded">
              Delivery recorded; installation unverified
            </option>
            <option value="operator_confirmed">
              Installation reported by operator
            </option>
          </Field>
          <Field label="Evidence or handoff note" name="note" />
        </Form>
      )}
    </>
  );
}
