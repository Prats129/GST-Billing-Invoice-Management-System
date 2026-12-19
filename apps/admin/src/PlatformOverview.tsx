import type { EntitlementClaims } from '@gst/contracts';
import { money } from './api.js';
import type { Operation } from './types.js';

export interface Overview {
  organizations: number;
  offline: number;
  pending: number;
  outstanding_paise: string;
  expiring: {
    organization_id: string;
    claims: EntitlementClaims;
    name: string;
  }[];
  operations: Operation[];
}

export function PlatformOverview({
  overview,
  refresh,
}: {
  overview: Overview | null;
  refresh: () => void;
}) {
  if (!overview) {
    return (
      <section className="card">
        <h2>Overview unavailable</h2>
        <p>Refresh to load current organization and agreement totals.</p>
        <button onClick={refresh}>Try again</button>
      </section>
    );
  }
  return (
    <>
      <dl className="card admin-metrics">
        <div>
          <dt>Organizations</dt>
          <dd>{overview.organizations}</dd>
          <small>{overview.pending} pending onboarding</small>
        </div>
        <div>
          <dt>Offline organizations</dt>
          <dd>{overview.offline}</dd>
        </div>
        <div>
          <dt>Outstanding agreement balance</dt>
          <dd>{money(overview.outstanding_paise)}</dd>
        </div>
      </dl>
      <section className="card admin-overview-list">
        <div className="section-heading">
          <div>
            <h2>Expiring and expired grants</h2>
            <p>
              Recorded grants due within 30 days or already expired. Open the
              organization to verify access.
            </p>
          </div>
          <a href="#/organizations">View organizations</a>
        </div>
        {overview.expiring.length === 0 ? (
          <p className="muted">No recorded grants matching this window.</p>
        ) : (
          <ul>
            {overview.expiring.map(({ organization_id, name, claims }) => (
              <li key={organization_id}>
                <a href={'#/organizations/' + organization_id + '/licenses'}>
                  {name}
                </a>
                {claims.expiresAt && (
                  <time dateTime={claims.expiresAt}>
                    {new Date(claims.expiresAt).toLocaleDateString('en-IN')}
                  </time>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="card admin-overview-list">
        <div className="section-heading">
          <h2>Operations needing attention</h2>
          <a href="#/operations">View operations</a>
        </div>
        {overview.operations.length === 0 ? (
          <p className="muted">No open operations.</p>
        ) : (
          <ul>
            {overview.operations.map((operation) => (
              <li key={operation.id}>
                <a href={'#/operations/' + operation.id}>
                  {operation.kind.replaceAll('_', ' ')} ·{' '}
                  {operation.id.slice(0, 8)}
                </a>
                <span className="badge admin-state">{operation.state}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
