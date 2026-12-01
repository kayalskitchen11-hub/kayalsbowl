'use client';

import { useEffect, useState } from 'react';
import { Key01Icon, Search01Icon, UserCircleIcon, UserGroupIcon } from '@hugeicons/core-free-icons';
import { loadDashboardCustomers, resetOwnerPassword, updateOwnerProfile } from '../commerce';
import { DashboardCard, DashboardIcon } from './overview';

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' });

function Notice({ error, message }) {
  if (error) return <p className="dashboard-error" role="alert">{error}</p>;
  if (message) return <p className="dashboard-success" role="status">{message}</p>;
  return null;
}

export function OwnerAvatar({ profile = {} }) {
  const initial = [...(profile.name || profile.email || 'O')][0].toUpperCase();
  return <span className="dashboard-avatar" aria-hidden="true">{initial}</span>;
}

export function OwnerProfile({ profile, token, onChange, onExpired }) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState({});

  async function save(event) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setNotice({});
    try {
      const result = await updateOwnerProfile(token, fields.get('name').trim());
      onChange(result.profile);
      setNotice({ message: 'Profile saved.' });
    } catch (error) {
      if (error.status === 401 || error.status === 403) onExpired(error.message);
      else setNotice({ error: error.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <DashboardCard className="dashboard-account-panel" role="region" aria-labelledby="owner-profile-title">
      <div className="dashboard-profile-head">
        <OwnerAvatar profile={profile} />
        <div><h2 id="owner-profile-title">{profile.name || 'Store owner'}</h2><p>{profile.email}</p></div>
      </div>
      <dl className="dashboard-profile-info">
        <div><dt>Access</dt><dd>Owner</dd></div>
        <div><dt>Last sign-in</dt><dd>{profile.lastSignIn ? date.format(new Date(profile.lastSignIn)) : 'Unavailable'}</dd></div>
      </dl>
      <form className="dashboard-account-form" onSubmit={save}>
        <fieldset className="customer-fields" disabled={busy}>
          <label htmlFor="display-name">Display name</label>
          <input id="display-name" name="name" autoComplete="name" defaultValue={profile.name}
            required maxLength={80} pattern={'.*\\S.*'} />
        </fieldset>
        <Notice {...notice} />
        <button className="dashboard-action dashboard-action-primary" type="submit" disabled={busy}>
          <DashboardIcon icon={UserCircleIcon} size={17} /> {busy ? 'Saving…' : 'Save profile'}
        </button>
      </form>
    </DashboardCard>
  );
}

export function OwnerSettings({ token, onReset, onExpired }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function reset(event) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const currentPassword = fields.get('currentPassword');
    const newPassword = fields.get('newPassword');
    if (newPassword !== fields.get('confirmation')) {
      setError('The new passwords do not match.');
      return;
    }
    if (currentPassword === newPassword || new TextEncoder().encode(newPassword).length > 72) {
      setError('Choose a different password that is at most 72 bytes.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await resetOwnerPassword(token, currentPassword, newPassword);
      form.reset();
      onReset();
    } catch (cause) {
      if (cause.status === 401 || cause.status === 403) onExpired(cause.message);
      else setError(cause.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <DashboardCard className="dashboard-account-panel" role="region" aria-labelledby="owner-password-title">
      <div className="dashboard-profile-head">
        <span className="dashboard-avatar dashboard-settings-icon"><DashboardIcon icon={Key01Icon} size={24} /></span>
        <div><h2 id="owner-password-title">Reset password</h2><p>Enter your current password and choose a new one.</p></div>
      </div>
      <form className="dashboard-account-form" onSubmit={reset}>
        <fieldset className="customer-fields" disabled={busy}>
          <label htmlFor="current-password">Current password</label>
          <input id="current-password" name="currentPassword" type="password" autoComplete="current-password" required maxLength={1024} />
          <label htmlFor="new-password">New password</label>
          <input id="new-password" name="newPassword" type="password" autoComplete="new-password" required minLength={12}
            maxLength={72} aria-describedby="password-hint" />
          <p className="dashboard-field-hint" id="password-hint">Use at least 12 characters. You’ll sign in again after the reset.</p>
          <label htmlFor="confirm-password">Confirm new password</label>
          <input id="confirm-password" name="confirmation" type="password" autoComplete="new-password" required minLength={12} maxLength={72} />
        </fieldset>
        <Notice error={error} />
        <button className="dashboard-action dashboard-action-primary" type="submit" disabled={busy}>
          <DashboardIcon icon={Key01Icon} size={17} /> {busy ? 'Updating…' : 'Reset password'}
        </button>
      </form>
    </DashboardCard>
  );
}

export function CustomersPanel({ token, onExpired }) {
  const [query, setQuery] = useState({ page: 1, search: '' });
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    loadDashboardCustomers(token, query).then(data => {
      if (active) setResult(data);
    }).catch(error => {
      if (!active) return;
      if (error.status === 401 || error.status === 403) onExpired(error.message);
      else setError(error.message);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [token, query, onExpired]);

  function load(next) {
    setLoading(true);
    setError('');
    setQuery(next);
  }

  const pages = result ? Math.max(1, Math.ceil(result.count / result.pageSize)) : 1;

  return (
    <DashboardCard className="dashboard-customers" role="region" aria-labelledby="customers-title" aria-busy={loading}>
      <div className="dashboard-order-header">
        <div><h2 id="customers-title">Customer directory</h2>
          {result && <p className="dashboard-field-hint">{result.count} {result.count === 1 ? 'customer' : 'customers'}</p>}</div>
        <form className="dashboard-search" onSubmit={event => {
          event.preventDefault();
          const fields = new FormData(event.currentTarget);
          load({ page: 1, search: fields.get('search').trim() });
        }}>
          <input name="search" aria-label="Search customers" type="search" placeholder="Name, email, phone or area" maxLength={100} />
          <button className="dashboard-action" type="submit" disabled={loading}>
            <DashboardIcon icon={Search01Icon} size={17} /> Search
          </button>
        </form>
      </div>
      <Notice error={error} />
      {loading && <p className="dashboard-field-hint" role="status">Loading customers…</p>}
      {result?.customers.length > 0 ? (
        <div className="dashboard-table-wrap" role="region" aria-label="Customer directory results" tabIndex={0}>
          <table className="dashboard-table" role="table">
            <thead role="rowgroup"><tr role="row">
              <th scope="col">Customer</th><th scope="col">Area</th><th scope="col">Orders</th>
              <th scope="col">Paid amount</th><th scope="col">Last order</th>
            </tr></thead>
            <tbody role="rowgroup">{result.customers.map(customer => (
              <tr key={customer.email} role="row">
                <td role="cell"><span className="dashboard-cell-label" aria-hidden="true">Customer</span>
                  <strong>{customer.customer_name}</strong><small>{customer.email}</small>{customer.phone && <small>{customer.phone}</small>}</td>
                <td role="cell"><span className="dashboard-cell-label" aria-hidden="true">Area</span>{customer.delivery_area || '—'}</td>
                <td role="cell"><span className="dashboard-cell-label" aria-hidden="true">Orders</span>{customer.orders}<small>{customer.paid_orders} paid</small></td>
                <td role="cell"><span className="dashboard-cell-label" aria-hidden="true">Paid amount</span>{currency.format(customer.captured_paise / 100)}</td>
                <td role="cell"><span className="dashboard-cell-label" aria-hidden="true">Last order</span><time dateTime={customer.last_order_at}>
                  {date.format(new Date(customer.last_order_at))}</time></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      ) : result && !loading && (
        <div className="dashboard-empty">
          <DashboardIcon icon={UserGroupIcon} size={30} />
          <strong>{query.search ? 'No matching customers' : 'No customers yet'}</strong>
          <p>{query.search ? 'Try a different name, email, phone or area.' : 'Customers appear after they complete their checkout details.'}</p>
        </div>
      )}
      {pages > 1 && (
        <div className="dashboard-pages">
          <button className="dashboard-action" type="button" disabled={loading || query.page <= 1}
            onClick={() => load({ ...query, page: query.page - 1 })}>Previous</button>
          <span>Page {query.page} of {pages}</span>
          <button className="dashboard-action" type="button" disabled={loading || query.page >= pages}
            onClick={() => load({ ...query, page: query.page + 1 })}>Next</button>
        </div>
      )}
    </DashboardCard>
  );
}
