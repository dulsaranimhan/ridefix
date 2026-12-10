import { useCallback, useEffect, useState } from 'react';
import { BadgeCheck, CheckCircle2, Clock3, SlidersHorizontal, XCircle } from 'lucide-react';
import { useAdminAuth } from '../auth';
import { errorMessage } from './UsersPage';

type ApprovalStatus = 'pending' | 'approved' | 'rejected';

type ProviderProfile = {
  providerId: string;
  businessName: string;
  phone: string;
  address: string | null;
  services: string[];
  approvalStatus: ApprovalStatus;
  approvedAt: string | null;
  createdAt: string;
  isAvailable: boolean;
};

const STATUS_LABEL: Record<ApprovalStatus, string> = {
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
};
const STATUS_TONE: Record<ApprovalStatus, string> = {
  pending: 'purple',
  approved: 'success',
  rejected: 'danger',
};

/** Garages and service providers who filled in their business details, for an admin to approve. */
export function ProviderApprovalsPage() {
  const { apiFetch } = useAdminAuth();
  const [providers, setProviders] = useState<ProviderProfile[]>([]);
  const [filter, setFilter] = useState<'all' | ApprovalStatus>('pending');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const query = filter === 'all' ? '' : `?status=${filter}`;
      const response = await apiFetch(`/matching/admin/providers${query}`);
      if (!response.ok) throw new Error(await errorMessage(response));
      const body = (await response.json()) as { providers: ProviderProfile[] };
      setProviders(body.providers);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load providers');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, filter]);

  useEffect(() => {
    void load();
  }, [load]);

  async function decide(provider: ProviderProfile, status: ApprovalStatus) {
    setBusyId(provider.providerId);
    setError('');
    try {
      const response = await apiFetch(`/matching/admin/providers/${provider.providerId}/approval`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      if (!response.ok) throw new Error(await errorMessage(response));
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not update the provider');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <div className="rf-heading">
        <div>
          <h1>Provider approvals</h1>
          <p>
            Garages and service providers send their business details from the Provider app. Check
            and approve them here.
          </p>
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
            <h2>Provider profiles</h2>
            <p>Newest first.</p>
          </div>
        </div>

        <div className="rf-filters">
          <label className="rf-select-wrapper">
            <SlidersHorizontal size={16} />
            <select
              value={filter}
              onChange={(event) => setFilter(event.target.value as 'all' | ApprovalStatus)}
              aria-label="Approval status"
            >
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="all">All</option>
            </select>
          </label>
        </div>

        {loading && <div className="rf-admin-loading">Loading providers…</div>}

        <div className="rf-table-scroll">
          <table className="rf-table">
            <thead>
              <tr>
                <th>Business</th>
                <th>Services</th>
                <th>Phone</th>
                <th>Online</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {providers.map((provider) => (
                <tr key={provider.providerId}>
                  <td>
                    <strong>{provider.businessName}</strong>
                    <span className="rf-cell-sub">{provider.address ?? 'No address given'}</span>
                  </td>
                  <td>{provider.services.join(', ')}</td>
                  <td>{provider.phone}</td>
                  <td>{provider.isAvailable ? 'Yes' : 'No'}</td>
                  <td>
                    <span className={`rf-status ${STATUS_TONE[provider.approvalStatus]}`}>
                      {STATUS_LABEL[provider.approvalStatus]}
                    </span>
                  </td>
                  <td>
                    <div className="rf-row-actions">
                      {provider.approvalStatus !== 'approved' && (
                        <button
                          className="rf-row-button"
                          disabled={busyId === provider.providerId}
                          onClick={() => void decide(provider, 'approved')}
                        >
                          <CheckCircle2 size={14} /> Approve
                        </button>
                      )}
                      {provider.approvalStatus !== 'rejected' && (
                        <button
                          className="rf-row-button danger"
                          disabled={busyId === provider.providerId}
                          onClick={() => void decide(provider, 'rejected')}
                        >
                          <XCircle size={14} /> Reject
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {!loading && !error && providers.length === 0 && (
          <div className="rf-empty">
            {filter === 'pending' ? (
              <>
                <BadgeCheck size={16} /> No providers waiting for approval.
              </>
            ) : (
              <>
                <Clock3 size={16} /> No provider profiles here yet.
              </>
            )}
          </div>
        )}
      </section>
    </>
  );
}
