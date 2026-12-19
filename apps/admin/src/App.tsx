import { Brand, Icon } from '@gst/ui/brand';
import { PlatformOverview } from './PlatformOverview.js';
import type { Overview } from './PlatformOverview.js';
import type { Detail, Operation } from './types.js';
import { Field, Form, Table, OperationList } from './components.js';
import { LicensePanel } from './LicensePanel.js';
import { OrganizationOnboarding } from './OrganizationOnboarding.js';
import { HostedOnboarding, HostedPauseSummary } from './HostedOnboarding.js';
import { OperationFilters } from './OperationFilters.js';
import { CommercialSteps } from './CommercialSteps.js';
import { Diagnostics } from './Diagnostics.js';
import { BackupStatus } from './BackupStatus.js';
import { backupStatusResponseSchema } from '@gst/contracts';
import type { BackupStatusResponse } from '@gst/contracts';
import type { PlatformDiagnostics } from '@gst/contracts/platform';
import { value, iso, localDateTime } from './forms.js';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { platformSession } from '@gst/contracts/platform';
import type {
  PlatformSession,
  PlatformOrganizationView,
} from '@gst/contracts/platform';
import {
  api,
  setCsrf,
  requestKey,
  paise,
  money,
  download,
  onIdentityRequired,
  PlatformApiError,
} from './api.js';
import { IdentityConfirmation } from './IdentityConfirmation.js';
import { Notification } from '@gst/ui/notifications';
import { platformRecovery } from './problems.js';
import type { PlatformRecovery } from './problems.js';
export function App() {
  const [session, setSession] = useState<PlatformSession | null>(null),
    [starting, setStarting] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [message, setMessage] = useState('');
  const [route, setRoute] = useState(location.hash || '#/overview'),
    [attempt, setAttempt] = useState(0),
    [loading, setLoading] = useState(false),
    [detail, setDetail] = useState<Detail | null>(null),
    [organizations, setOrganizations] = useState<PlatformOrganizationView[]>(
      [],
    ),
    [hasMore, setHasMore] = useState(false),
    [offset, setOffset] = useState(0),
    [filter, setFilter] = useState({ q: '', edition: '', state: '' });
  const [overview, setOverview] = useState<Overview | null>(null),
    [operations, setOperations] = useState<Operation[]>([]),
    [sessions, setSessions] = useState<Record<string, unknown>[]>([]),
    [mfa, setMfa] = useState<{ secret: string; uri: string } | null>(null),
    [codes, setCodes] = useState<string[]>([]);
  const [selectedOperation, setSelectedOperation] = useState<Operation | null>(
    null,
  );
  const [operationsMore, setOperationsMore] = useState(false);
  const [backupStatus, setBackupStatus] = useState<BackupStatusResponse | null>(
    null,
  );
  const dirtyForms = useRef(new Set<string>());
  const [errorCode, setErrorCode] = useState('');
  const [diagnostics, setDiagnostics] = useState<PlatformDiagnostics | null>(
    null,
  );
  const [confirming, setConfirming] = useState(false);
  const pendingIdentity = useRef<{
    resolve: () => void;
    reject: (reason: Error) => void;
  } | null>(null);
  const cancelIdentity = () => {
    pendingIdentity.current?.reject(
      new PlatformApiError(0, 'CANCELLED', 'Identity confirmation cancelled.'),
    );
    pendingIdentity.current = null;
    setConfirming(false);
  };
  useEffect(() => {
    const remove = onIdentityRequired(
      () =>
        new Promise<void>((resolve, reject) => {
          if (pendingIdentity.current) {
            reject(
              new Error('Complete the current identity confirmation first.'),
            );
            return;
          }
          pendingIdentity.current = { resolve, reject };
          setConfirming(true);
        }),
    );
    return () => {
      remove();
      pendingIdentity.current?.reject(
        new PlatformApiError(0, 'CANCELLED', 'Page closed.'),
      );
      pendingIdentity.current = null;
    };
  }, []);
  const busyRef = useRef(false);
  const dirty = useRef(false),
    lastRoute = useRef(route);
  const [section, id, tab = 'overview'] = route
    .split('?')[0]!
    .replace(/^#\//, '')
    .split('/');
  const refresh = () => setAttempt((v) => v + 1);
  async function loadSession() {
    const s = platformSession.parse(await api('auth/session'));
    setCsrf(s.csrfToken);
    setSession(s);
  }
  useEffect(() => {
    void loadSession()
      .catch((reason: unknown) => {
        setSession(null);
        if (
          reason instanceof PlatformApiError &&
          reason.code !== 'UNAUTHENTICATED'
        ) {
          setError(reason.message);
          setErrorCode(reason.code);
        }
      })
      .finally(() => setStarting(false));
  }, []);
  useEffect(() => {
    const changed = () => {
      const next = location.hash || '#/overview';
      if (next === lastRoute.current) return;
      if (dirty.current && !confirm('Discard your unsaved changes?')) {
        history.replaceState(null, '', lastRoute.current);
        return;
      }
      dirty.current = false;
      cancelIdentity();
      dirtyForms.current.clear();
      lastRoute.current = next;
      setRoute(next);
      setError('');
      setMessage('');
    };
    const unload = (e: BeforeUnloadEvent) => {
      if (dirty.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    const expired = () => {
      cancelIdentity();
      setSession(null);
      setCsrf('');
      setDetail(null);
      setError('Your session expired. Sign in again.');
      dirty.current = false;
      dirtyForms.current.clear();
    };
    addEventListener('platform-session-expired', expired);
    addEventListener('hashchange', changed);
    addEventListener('beforeunload', unload);
    return () => {
      removeEventListener('platform-session-expired', expired);
      removeEventListener('hashchange', changed);
      removeEventListener('beforeunload', unload);
    };
  }, []);
  async function run(action: () => Promise<unknown>) {
    if (busyRef.current) throw new Error('Wait for the current request.');
    busyRef.current = true;
    setBusy(true);
    setError('');
    setErrorCode('');
    setMessage('');
    try {
      const result = await action();
      setMessage('Saved.');
      refresh();
      return result;
    } catch (e) {
      if (e instanceof PlatformApiError && e.code === 'REQUEST_CANCELLED')
        throw e;
      setError(e instanceof Error ? e.message : 'Request failed.');
      setErrorCode(e instanceof PlatformApiError ? e.code : '');
      throw e;
    } finally {
      setBusy(false);
      busyRef.current = false;
    }
  }
  const save = (path: string, body: unknown, method = 'POST') =>
    run(() => api(path, body, method));
  useEffect(() => {
    if (!session?.mfaVerified) return;
    let active = true;
    setLoading(true);
    setError('');
    if (detail?.organization.id !== id) setDetail(null);
    const load = async () => {
      if (section === 'organizations' && id && id !== 'new') {
        if (!/^[a-f0-9-]{36}$/i.test(id))
          throw new Error('This organization link is invalid.');
        const d = await api<Detail>('organizations/' + id);
        if (active) setDetail(d);
      } else if (section === 'organizations' && id !== 'new') {
        const p = new URLSearchParams({ ...filter, offset: String(offset) });
        const d = await api<{
          items: PlatformOrganizationView[];
          hasMore: boolean;
        }>('organizations?' + p);
        if (active) {
          setOrganizations(d.items);
          setHasMore(d.hasMore);
        }
      } else if (section === 'operations') {
        setDiagnostics(null);
        setSelectedOperation(null);
        if (id) {
          if (!/^[a-f0-9-]{36}$/i.test(id))
            throw new Error(
              'This operation link is invalid. Open Operations to search its ID.',
            );
          const operation = await api<Operation>('operations/' + id);
          if (active) setSelectedOperation(operation);
          return;
        }
        const [d, checks, backups] = await Promise.all([
          api<{ items: Operation[]; hasMore: boolean }>(
            'operations/search?' + (route.split('?')[1] ?? ''),
          ),
          api<PlatformDiagnostics>('diagnostics').catch((reason: unknown) => {
            if (active) {
              setError(
                reason instanceof Error
                  ? reason.message
                  : 'System checks are unavailable. Refresh to try again.',
              );
              setErrorCode(
                reason instanceof PlatformApiError ? reason.code : '',
              );
            }
            return null;
          }),
          api('backups/status')
            .then((value) => backupStatusResponseSchema.parse(value))
            .catch(() => null),
        ]);
        if (active) {
          setOperations(d.items);
          setOperationsMore(d.hasMore);
          setDiagnostics(checks);
          setBackupStatus(backups);
        }
      } else if (section === 'security') {
        const d = await api<Record<string, unknown>[]>('auth/sessions');
        if (active) setSessions(d);
      } else if (section === 'overview') {
        setOverview(null);
        const d = await api<Overview>('overview');
        if (active) setOverview(d);
      }
    };
    void load()
      .catch((e) => {
        if (active) {
          setError(e.message);
          setErrorCode(e instanceof PlatformApiError ? e.code : '');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [route, attempt, session?.mfaVerified, offset, filter, section, id]);
  const mark = (v: boolean, source = 'default') => {
    if (v) dirtyForms.current.add(source);
    else dirtyForms.current.delete(source);
    dirty.current = dirtyForms.current.size > 0;
  };
  const recover = (target: PlatformRecovery) => {
    if (target === 'reload') {
      if (
        !dirty.current ||
        confirm(
          'Reload the latest page? Unsaved entries will be discarded. Copy any details you want to keep first.',
        )
      )
        location.reload();
    } else {
      location.hash =
        (target === 'payments' || target === 'licenses') && id && id !== 'new'
          ? `#/organizations/${id}/${target}`
          : `#/${target === 'payments' || target === 'licenses' ? 'organizations' : target}`;
    }
  };
  const recovery = platformRecovery(errorCode);
  if (starting)
    return (
      <main className="auth-shell admin-auth">
        <p role="status">Opening Platform Admin…</p>
      </main>
    );
  if (!session)
    return (
      <main className="auth-shell admin-auth">
        <Brand label="Platform Admin" />
        {error && (
          <Notification message={error} onDismiss={() => setError('')} />
        )}
        <Form
          title="Publisher sign in"
          primaryHeading
          submit="Sign in"
          busy={busy}
          dirty={mark}
          onSave={(d) =>
            run(async () => {
              const s = platformSession.parse(
                await api('auth/login', {
                  email: value(d, 'email'),
                  password: value(d, 'password'),
                }),
              );
              setCsrf(s.csrfToken);
              setSession(s);
            })
          }
        >
          <Field
            label="Email"
            name="email"
            type="email"
            autoComplete="username"
          />
          <Field
            label="Password"
            name="password"
            type="password"
            autoComplete="current-password"
          />
        </Form>
      </main>
    );
  if (!session.mfaVerified)
    return (
      <main className="auth-shell admin-auth">
        <Brand label="Platform Admin" />
        <h1>Secure your platform account</h1>
        {error && (
          <Notification message={error} onDismiss={() => setError('')} />
        )}
        {!session.mfaEnabled && !mfa && (
          <button
            onClick={() =>
              void run(async () =>
                setMfa(await api('auth/mfa/setup', {})),
              ).catch(() => {})
            }
          >
            Set up authenticator
          </button>
        )}
        {mfa && (
          <section className="card">
            <p>Add this secret to your authenticator app. Keep it private.</p>
            <code>{mfa.secret}</code>
            <a href={mfa.uri}>Open authenticator</a>
          </section>
        )}
        <Form
          title={
            session.mfaEnabled
              ? 'Two-step verification'
              : 'Confirm authenticator'
          }
          submit="Verify"
          busy={busy}
          dirty={mark}
          onSave={(d) =>
            run(async () => {
              const r = await api<{ recoveryCodes: string[] }>(
                'auth/mfa/' + (session.mfaEnabled ? 'verify' : 'enroll'),
                { code: value(d, 'code') },
              );
              setCodes(r.recoveryCodes);
              setMfa(null);
              await loadSession();
            })
          }
        >
          <Field
            label="Verification or recovery code"
            name="code"
            autoComplete="one-time-code"
          />
        </Form>
      </main>
    );
  const org =
      section === 'organizations' && detail && detail.organization.id === id
        ? detail.organization
        : undefined,
    base = 'organizations/' + id;
  return (
    <div className="app-shell admin-shell">
      <a
        className="skip-link"
        href="#admin-content"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById('admin-content')?.focus();
        }}
      >
        Skip to content
      </a>
      <aside className="sidebar admin-sidebar">
        <div className="sidebar-brand">
          <Brand label="Platform Admin" />
        </div>
        <nav aria-label="Platform navigation">
          <a
            href="#/overview"
            aria-current={section === 'overview' ? 'page' : undefined}
          >
            <Icon name="home" />
            Overview
          </a>
          <a
            href="#/organizations"
            aria-current={section === 'organizations' ? 'page' : undefined}
          >
            <Icon name="building" />
            Organizations
          </a>
          <a
            href="#/operations"
            aria-current={section === 'operations' ? 'page' : undefined}
          >
            <Icon name="activity" />
            Operations
          </a>
          <a
            className="admin-security-link"
            href="#/security"
            aria-current={section === 'security' ? 'page' : undefined}
          >
            <Icon name="shield" />
            Account security
          </a>
        </nav>
        <div className="sidebar-bottom admin-owner">
          <div>
            <strong>{session.user.name}</strong>
            <small>Platform owner</small>
          </div>
          <button
            className="icon-button"
            type="button"
            aria-label="Sign out"
            title="Sign out"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await api('auth/logout', {});
                setSession(null);
                setCsrf('');
              }).catch(() => {})
            }
          >
            <Icon name="logout" />
          </button>
        </div>
      </aside>
      <div className="main-column">
        <header className="admin-topbar">
          {org ? (
            <div>
              <a href="#/organizations">Organizations</a>
              <Icon name="chevron" size={14} />
              <strong>{org.name}</strong>
            </div>
          ) : (
            <span>Platform Admin</span>
          )}
          <button
            className="button-quiet"
            type="button"
            onClick={refresh}
            disabled={busy || loading}
          >
            <Icon name="refresh" size={17} />
            Refresh
          </button>
        </header>
        <main className="workspace-content" id="admin-content" tabIndex={-1}>
          <div className="page-heading">
            <div>
              <h1>
                {org?.name ??
                  (id === 'new'
                    ? 'Register organization'
                    : section === 'security'
                      ? 'Account security'
                      : section === 'operations'
                        ? 'Operations'
                        : section === 'organizations'
                          ? 'Organizations'
                          : 'Overview')}
              </h1>
            </div>
            {org && (
              <span className="badge admin-state">
                {org.edition === 'saas' ? 'Online' : 'Offline'} · {org.state}
              </span>
            )}
          </div>
          {error && (
            <Notification message={error} onDismiss={() => setError('')}>
              {error}
              {recovery ? (
                <button
                  disabled={busy}
                  onClick={() => recover(recovery.target)}
                >
                  {recovery.label}
                </button>
              ) : (
                <button disabled={busy} onClick={refresh}>
                  Refresh status
                </button>
              )}
            </Notification>
          )}
          {message && (
            <Notification
              message={message}
              kind="success"
              onDismiss={() => setMessage('')}
            />
          )}
          {codes.length > 0 && (
            <section className="card warning">
              <h2>Save your recovery codes now</h2>
              <p>These codes are shown once. Each works only once.</p>
              {codes.map((c) => (
                <code key={c}>
                  {c}
                  <br />
                </code>
              ))}
              <button
                onClick={() => {
                  download('platform-recovery-codes.json', codes);
                }}
              >
                Download codes
              </button>
              <button onClick={() => setCodes([])}>I saved them</button>
            </section>
          )}
          {loading && <p role="status">Loading…</p>}
          {section === 'overview' && !loading && (
            <PlatformOverview overview={overview} refresh={refresh} />
          )}
          {section === 'organizations' && !id && (
            <>
              <div className="toolbar">
                <form
                  onSubmit={(e: FormEvent<HTMLFormElement>) => {
                    e.preventDefault();
                    const d = new FormData(e.currentTarget);
                    setOffset(0);
                    setFilter({
                      q: value(d, 'q'),
                      edition: value(d, 'edition'),
                      state: value(d, 'state'),
                    });
                  }}
                >
                  <input
                    aria-label="Search organizations"
                    name="q"
                    defaultValue={filter.q}
                    placeholder="Search name or email"
                    maxLength={80}
                  />
                  <select
                    aria-label="Edition"
                    name="edition"
                    defaultValue={filter.edition}
                  >
                    <option value="">All editions</option>
                    <option value="saas">Online</option>
                    <option value="offline">Offline</option>
                  </select>
                  <select
                    aria-label="Lifecycle"
                    name="state"
                    defaultValue={filter.state}
                  >
                    <option value="">All states</option>
                    <option>registered</option>
                    <option>pending</option>
                    <option>archived</option>
                  </select>
                  <button>Search</button>
                </form>
                <a className="button primary" href="#/organizations/new">
                  Add organization
                </a>
              </div>
              <section className="card scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Organization</th>
                      <th>Edition</th>
                      <th>Contact</th>
                      <th>State</th>
                    </tr>
                  </thead>
                  <tbody>
                    {organizations.map((o) => (
                      <tr key={o.id}>
                        <td>
                          <a href={'#/organizations/' + o.id}>{o.name}</a>
                        </td>
                        <td>{o.edition === 'saas' ? 'Online' : 'Offline'}</td>
                        <td>{o.email}</td>
                        <td>
                          <span
                            className={
                              o.state === 'pending'
                                ? 'badge badge-amber admin-state'
                                : 'badge admin-state'
                            }
                          >
                            {o.state}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!organizations.length && !loading && (
                  <p>No matching organizations.</p>
                )}
                <div className="actions">
                  <button
                    disabled={!offset}
                    onClick={() => setOffset((v) => Math.max(0, v - 50))}
                  >
                    Previous
                  </button>
                  <button
                    disabled={!hasMore || offset >= 10000}
                    onClick={() => setOffset((v) => v + 50)}
                  >
                    Next
                  </button>
                </div>
              </section>
            </>
          )}
          {section === 'organizations' && id === 'new' && (
            <OrganizationOnboarding
              busy={busy}
              mark={(dirty) => mark(dirty, 'onboarding')}
              run={run}
              onDone={(organizationId) => {
                location.hash = '/organizations/' + organizationId;
              }}
            />
          )}
          {org && (
            <>
              <nav className="tabs" aria-label="Organization sections">
                {[
                  'overview',
                  'subscription',
                  'payments',
                  'licenses',
                  'activity',
                ].map((t) => (
                  <a
                    key={t}
                    aria-current={tab === t ? 'page' : undefined}
                    href={'#/organizations/' + id + '/' + t}
                  >
                    {t}
                  </a>
                ))}
              </nav>
              {tab === 'overview' && (
                <>
                  {org.edition === 'saas' && (
                    <HostedOnboarding
                      key={org.id}
                      detail={detail!}
                      busy={busy}
                      save={save}
                      run={run}
                    />
                  )}
                  <CommercialSteps detail={detail!} />
                  <Form
                    title="Contact and lifecycle"
                    busy={busy || org.state === 'pending'}
                    dirty={mark}
                    onSave={(d) =>
                      save(
                        base,
                        {
                          version: org.version,
                          name: value(d, 'name'),
                          email: value(d, 'email'),
                          contactName: value(d, 'contactName'),
                          phone: value(d, 'phone'),
                          state: value(d, 'state'),
                          requestKey: requestKey(),
                        },
                        'PUT',
                      )
                    }
                  >
                    {org.state === 'pending' && (
                      <p role="status">
                        Complete owner setup, then verify hosted status to edit
                        this record.
                      </p>
                    )}
                    <div className="grid">
                      <Field
                        label="Business name"
                        name="name"
                        defaultValue={org.name}
                      />
                      <Field
                        label="Contact email"
                        name="email"
                        type="email"
                        defaultValue={org.email}
                      />
                      <Field
                        label="Contact name"
                        name="contactName"
                        defaultValue={org.contact_name}
                        required={false}
                      />
                      <Field
                        label="Phone"
                        name="phone"
                        defaultValue={org.phone}
                        required={false}
                      />
                      <Field
                        label="Lifecycle state"
                        name="state"
                        defaultValue={org.state}
                      >
                        {org.state === 'pending' && (
                          <option value="pending">Pending</option>
                        )}
                        <option value="registered">Registered</option>
                        <option value="archived">Archived</option>
                      </Field>
                    </div>
                    <p className="muted">
                      Archiving this directory entry leaves customer access
                      unchanged.
                    </p>
                  </Form>
                  <details className="card">
                    <summary>Runtime identity</summary>
                    <p>
                      Organization <code>{org.runtime_id}</code>
                    </p>
                    {org.installation_id && (
                      <p>
                        Installation <code>{org.installation_id}</code>
                      </p>
                    )}
                  </details>
                </>
              )}
              {tab === 'subscription' && (
                <>
                  <section className="card">
                    <h2>Agreements</h2>
                    <p>
                      Agreed terms and installed access are separate. Expired
                      subscriptions become read-only; perpetual licenses remain
                      valid after maintenance expiry.
                    </p>
                    <Table
                      rows={detail!.agreements.map((a) => ({
                        id: a.id,
                        type: a.kind,
                        total: money(a.total_paise),
                        paid: money(a.paid_paise),
                        balance: money(
                          (
                            BigInt(a.total_paise) - BigInt(a.paid_paise)
                          ).toString(),
                        ),
                        state: a.state,
                        starts: localDateTime(a.starts_at),
                        ends: localDateTime(a.ends_at),
                        due: a.due_date,
                        reference: a.reference,
                      }))}
                    />
                  </section>
                  <Form
                    title="Record agreed terms"
                    busy={busy}
                    dirty={mark}
                    onSave={(d) =>
                      save(base + '/agreements', {
                        kind: value(d, 'kind'),
                        startsAt: iso(d, 'startsAt'),
                        endsAt: value(d, 'endsAt') ? iso(d, 'endsAt') : null,
                        dueDate: value(d, 'dueDate'),
                        totalPaise: paise(value(d, 'amount')),
                        reference: value(d, 'reference'),
                        requestKey: requestKey(),
                      })
                    }
                  >
                    <div className="grid">
                      <Field label="Agreement type" name="kind">
                        <option>subscription</option>
                        {org.edition === 'offline' && (
                          <>
                            <option>perpetual</option>
                            <option>maintenance</option>
                          </>
                        )}
                      </Field>
                      <Field
                        label="Starts at"
                        name="startsAt"
                        type="datetime-local"
                      />
                      <Field
                        label="Ends at (blank for perpetual)"
                        name="endsAt"
                        type="datetime-local"
                        required={false}
                      />
                      <Field label="Due date" name="dueDate" type="date" />
                      <Field label="Agreed total (INR)" name="amount" />
                      <Field
                        label="External reference"
                        name="reference"
                        required={false}
                      />
                    </div>
                    <p className="muted">
                      Internal agreement only. No GST sales invoice or tax
                      calculation is generated.
                    </p>
                  </Form>
                  <Form
                    title="Void agreement and retain history"
                    busy={busy}
                    dirty={mark}
                    onSave={(d) => {
                      const a = detail!.agreements.find(
                        (a) => a.id === value(d, 'agreementId'),
                      );
                      return save(base + '/agreements/' + a?.id + '/void', {
                        version: a?.version,
                        reason: value(d, 'reason'),
                        requestKey: requestKey(),
                      });
                    }}
                  >
                    <Field label="Agreement" name="agreementId">
                      <option value="">Choose agreement</option>
                      {detail!.agreements
                        .filter((a) => a.state === 'active')
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.kind} · {a.id}
                          </option>
                        ))}
                    </Field>
                    <Field label="Reason" name="reason" />
                  </Form>
                  {org.edition === 'saas' && (
                    <>
                      <section className="card">
                        <h2>Verified business-write status</h2>
                        <HostedPauseSummary detail={detail!} />
                        <button
                          disabled={busy}
                          onClick={() =>
                            void save(base + '/check', {}).catch(() => {})
                          }
                        >
                          Verify hosted status
                        </button>
                      </section>
                      <Form
                        title="Pause or resume business changes"
                        busy={busy}
                        dirty={mark}
                        onSave={(d) =>
                          save(base + '/pause', {
                            paused: value(d, 'paused') === 'true',
                            reason: value(d, 'reason'),
                            requestKey: requestKey(),
                          })
                        }
                      >
                        <p>
                          If identity confirmation is needed, it will open here.
                          Viewing and printing remain available.
                        </p>
                        <Field label="Action" name="paused">
                          <option value="true">Pause writes</option>
                          <option value="false">Resume writes</option>
                        </Field>
                        <Field label="Reason" name="reason" />
                      </Form>
                    </>
                  )}
                </>
              )}
              {tab === 'payments' && (
                <>
                  <section className="card">
                    <h2>Receipts and adjustments</h2>
                    <Table
                      rows={detail!.receipts.map((r) => ({
                        id: r.id,
                        agreement: r.agreement_id,
                        received: money(r.amount_paise),
                        'received at': localDateTime(r.received_at),
                        reference: r.reference,
                      }))}
                    />
                    <Table
                      rows={detail!.adjustments.map((adjustment) => ({
                        id: adjustment.id,
                        receipt: adjustment.receipt_id,
                        kind: adjustment.kind,
                        amount: money(adjustment.amount_paise),
                        reason: adjustment.reason,
                        recorded: localDateTime(adjustment.created_at),
                      }))}
                    />
                  </section>
                  <Form
                    title="Record payment received"
                    busy={busy}
                    dirty={mark}
                    onSave={(d) =>
                      save(base + '/receipts', {
                        agreementId: value(d, 'agreementId'),
                        amountPaise: paise(value(d, 'amount')),
                        receivedAt: iso(d, 'receivedAt'),
                        reference: value(d, 'reference'),
                        requestKey: requestKey(),
                      })
                    }
                  >
                    <Field label="Agreement" name="agreementId">
                      <option value="">Choose agreement</option>
                      {detail!.agreements
                        .filter((a) => a.state === 'active')
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.kind} · balance{' '}
                            {money(
                              (
                                BigInt(a.total_paise) - BigInt(a.paid_paise)
                              ).toString(),
                            )}{' '}
                            · {a.id}
                          </option>
                        ))}
                    </Field>
                    <div className="grid">
                      <Field label="Received amount (INR)" name="amount" />
                      <Field
                        label="Received at"
                        name="receivedAt"
                        type="datetime-local"
                      />
                      <Field label="Payment reference" name="reference" />
                    </div>
                    <p>
                      No access is enabled automatically by recording payment.
                    </p>
                  </Form>
                  <Form
                    title="Record refund or reverse a receipt"
                    busy={busy}
                    dirty={mark}
                    onSave={(d) =>
                      save(base + '/adjustments', {
                        receiptId: value(d, 'receiptId'),
                        amountPaise: paise(value(d, 'amount')),
                        kind: value(d, 'kind'),
                        reason: value(d, 'reason'),
                        requestKey: requestKey(),
                      })
                    }
                  >
                    <Field label="Receipt" name="receiptId">
                      <option value="">Choose receipt</option>
                      {detail!.receipts.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.reference} · {r.id}
                        </option>
                      ))}
                    </Field>
                    <Field label="Adjustment type" name="kind">
                      <option value="refund">
                        Refund completed externally
                      </option>
                      <option value="reversal">Reverse mistaken receipt</option>
                    </Field>
                    <Field label="Amount (INR)" name="amount" />
                    <Field label="Reason" name="reason" />
                  </Form>
                </>
              )}
              {tab === 'licenses' && (
                <LicensePanel
                  key={org.id}
                  detail={detail!}
                  busy={busy}
                  mark={mark}
                  save={save}
                  run={run}
                />
              )}
              {tab === 'activity' && (
                <>
                  <section className="card">
                    <h2>Organization activity</h2>
                    <Table
                      rows={detail!.activity.map(
                        ({
                          id,
                          created_at,
                          action,
                          actor_id,
                          target_id,
                          metadata,
                        }) => ({
                          time: localDateTime(created_at),
                          action,
                          record: target_id,
                          details: { id, actorId: actor_id, metadata },
                        }),
                      )}
                    />
                  </section>
                  <section className="card">
                    <h2>Operations</h2>
                    <OperationList
                      operations={detail!.operations}
                      busy={busy}
                      retry={(operation) =>
                        save('operations/' + operation + '/retry', {})
                      }
                    />
                  </section>
                </>
              )}
            </>
          )}
          {section === 'operations' && (
            <>
              {id ? (
                <section className="card">
                  <a href="#/operations">← All operations</a>
                  <h2>Operation details</h2>
                  <code>{id}</code>
                  {selectedOperation && (
                    <OperationList
                      operations={[selectedOperation]}
                      busy={busy}
                      retry={(operation) =>
                        save('operations/' + operation + '/retry', {})
                      }
                    />
                  )}
                </section>
              ) : (
                <>
                  {diagnostics && <Diagnostics value={diagnostics} />}
                  <BackupStatus value={backupStatus} />
                  <section className="card">
                    <h2>Cross-database operations</h2>
                    <p>
                      Completed means a committed SaaS receipt was verified.
                      Failed requests can need reconciliation before retry.
                    </p>
                    <OperationFilters
                      route={route}
                      hasMore={operationsMore}
                      busy={busy || loading}
                    />
                    <OperationList
                      operations={operations}
                      busy={busy}
                      retry={(operation) =>
                        save('operations/' + operation + '/retry', {})
                      }
                    />
                  </section>
                </>
              )}
            </>
          )}
          {section === 'security' && (
            <>
              <div className="admin-security-grid">
                <Form
                  title="Confirm sensitive actions (valid for five minutes)"
                  submit="Confirm identity"
                  busy={busy}
                  dirty={mark}
                  onSave={(d) =>
                    save('auth/confirm', {
                      password: value(d, 'password'),
                      code: value(d, 'code'),
                    })
                  }
                >
                  <Field
                    label="Current password"
                    name="password"
                    type="password"
                  />
                  <Field
                    label="Fresh verification or recovery code"
                    name="code"
                  />
                </Form>
                <Form
                  title="Change password and sign out all sessions"
                  busy={busy}
                  dirty={mark}
                  onSave={(d) =>
                    run(async () => {
                      await api('auth/password', {
                        password: value(d, 'password'),
                      });
                      setSession(null);
                      setCsrf('');
                    })
                  }
                >
                  <Field
                    label="New password (at least 15 characters)"
                    name="password"
                    type="password"
                  />
                </Form>
              </div>
              <section className="card">
                <h2>Active sessions</h2>
                <Table rows={sessions} />
                <button
                  disabled={busy}
                  onClick={() =>
                    void save('auth/revoke-others', {}).catch(() => {})
                  }
                >
                  Revoke other sessions
                </button>
                <p>
                  Keep the host recovery credential separately in protected
                  storage. Account recovery requires host access and revokes all
                  sessions.
                </p>
              </section>
            </>
          )}
          {confirming && (
            <IdentityConfirmation
              onCancel={cancelIdentity}
              onConfirmed={() => {
                const pending = pendingIdentity.current;
                pendingIdentity.current = null;
                setConfirming(false);
                pending?.resolve();
              }}
            />
          )}
          <footer>
            Publisher administration · Customer financial data is not available
            here.
          </footer>
        </main>
      </div>
    </div>
  );
}
