import { useCallback, useEffect, useState } from 'react';
import { Ban, CheckCircle2, Search, SlidersHorizontal, UsersRound } from 'lucide-react';
import { useAdminAuth } from '../auth';

type Role = 'driver' | 'provider' | 'admin';
type AccountStatus = 'active' | 'blocked';

export type AccountUser = {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: Role;
  status: AccountStatus;
  createdAt: string;
};

/** Reads the `{ error: { message } }` body every RideFix service sends, or falls back to the status. */
export async function errorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: { message?: string } };
    if (body.error?.message) return body.error.message;
  } catch {
    // Not JSON; use the status below.
  }
  return `Request failed (${response.status})`;
}

/** Admin list of drivers and providers, with block / unblock (auth-service). */
export function UsersPage() {
  const { apiFetch, user: admin } = useAdminAuth();
  const [users, setUsers] = useState<AccountUser[]>([]);
  const [query, setQuery] = useState('');
  const [role, setRole] = useState<'all' | Role>('all');
  const [status, setStatus] = useState<'all' | AccountStatus>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const params = new URLSearchParams({ limit: '200' });
    if (role !== 'all') params.set('role', role);
    if (status !== 'all') params.set('status', status);
    if (query.trim()) params.set('q', query.trim());
    try {
      const response = await apiFetch(`/auth/admin/users?${params.toString()}`);
      if (!response.ok) throw new Error(await errorMessage(response));
      const body = (await response.json()) as { users: AccountUser[] };
      setUsers(body.users);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load users');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, role, status, query]);

  useEffect(() => {
    // Wait a moment after typing before searching.
    const timer = window.setTimeout(() => void load(), 300);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function setAccountStatus(target: AccountUser, next: AccountStatus) {
    const verb = next === 'blocked' ? 'Block' : 'Unblock';
    if (!window.confirm(`${verb} ${target.fullName} (${target.email})?`)) return;
    setBusyId(target.id);
    setError('');
    try {
      const response = await apiFetch(`/auth/admin/users/${target.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: next }),
      });
      if (!response.ok) throw new Error(await errorMessage(response));
      const body = (await response.json()) as { user: AccountUser };
      setUsers((current) => current.map((row) => (row.id === body.user.id ? body.user : row)));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not update the user');
    } finally {
      setBusyId(null);
    }
  }

  const blockedCount = users.filter((row) => row.status === 'blocked').length;

  return (
    <>
      <div className="rf-heading">
        <div>
          <h1>Users</h1>
          <p>Drivers and providers registered on RideFix. Blocked users cannot sign in.</p>
        </div>
      </div>

      <div className="rf-stat-grid rf-stat-grid-2">
        <div className="rf-stat">
          <div className="rf-stat-icon blue">
            <UsersRound />
          </div>
          <div>
            <div className="rf-stat-title">Users shown</div>
            <div className="rf-stat-value">{users.length}</div>
            <div className="rf-stat-note">Matching the filters below</div>
          </div>
        </div>
        <div className="rf-stat">
          <div className="rf-stat-icon orange">
            <Ban />
          </div>
          <div>
            <div className="rf-stat-title">Blocked</div>
            <div className="rf-stat-value">{blockedCount}</div>
            <div className="rf-stat-note">In this list</div>
          </div>
        </div>
      </div>

      {error && (
        <div className="rf-admin-error" role="alert">
          {error}
        </div>
      )}

      <section className="rf-panel">
        <div className="rf-panel-head">
          <div>
            <h2>All accounts</h2>
            <p>Newest first. Admin accounts cannot be blocked here.</p>
          </div>
        </div>

        <div className="rf-filters">
          <label className="rf-search">
            <Search size={16} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search name or email"
              aria-label="Search users"
            />
          </label>
          <label className="rf-select-wrapper">
            <SlidersHorizontal size={16} />
            <select
              value={role}
              onChange={(event) => setRole(event.target.value as 'all' | Role)}
              aria-label="Role"
            >
              <option value="all">All roles</option>
              <option value="driver">Drivers</option>
              <option value="provider">Providers</option>
              <option value="admin">Admins</option>
            </select>
          </label>
          <label className="rf-select-wrapper">
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value as 'all' | AccountStatus)}
              aria-label="Status"
            >
              <option value="all">Any status</option>
              <option value="active">Active</option>
              <option value="blocked">Blocked</option>
            </select>
          </label>
        </div>

        {loading && <div className="rf-admin-loading">Loading users…</div>}

        <div className="rf-table-scroll">
          <table className="rf-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Role</th>
                <th>Phone</th>
                <th>Joined</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {users.map((row) => (
                <tr key={row.id}>
                  <td>
                    <strong>{row.fullName}</strong>
                    <span className="rf-cell-sub">{row.email}</span>
                  </td>
                  <td className="rf-capitalize">{row.role}</td>
                  <td>{row.phone ?? '–'}</td>
                  <td>{new Date(row.createdAt).toLocaleDateString()}</td>
                  <td>
                    <span className={`rf-status ${row.status === 'active' ? 'success' : 'danger'}`}>
                      {row.status === 'active' ? 'Active' : 'Blocked'}
                    </span>
                  </td>
                  <td>
                    {row.role === 'admin' || row.id === admin.id ? (
                      <span className="rf-cell-sub">–</span>
                    ) : row.status === 'active' ? (
                      <button
                        className="rf-row-button danger"
                        disabled={busyId === row.id}
                        onClick={() => void setAccountStatus(row, 'blocked')}
                      >
                        <Ban size={14} /> Block
                      </button>
                    ) : (
                      <button
                        className="rf-row-button"
                        disabled={busyId === row.id}
                        onClick={() => void setAccountStatus(row, 'active')}
                      >
                        <CheckCircle2 size={14} /> Unblock
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {!loading && !error && users.length === 0 && (
          <div className="rf-empty">No users match these filters.</div>
        )}
      </section>
    </>
  );
}
