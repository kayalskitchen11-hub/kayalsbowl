'use client';

import { useState } from 'react';
import Brand from '../brand';
import { commerceConfigured, loadDashboard, signInOwner } from '../commerce';
import { fruits, plans } from '../menu';
import SpotlightCard from './react-bits/SpotlightCard';

const statusLabels = {
  paid: 'Paid',
  pending: 'Awaiting payment',
  setup_failed: 'Setup failed',
  creating: 'Preparing',
};
const initialFilter = { status: 'all', page: 1 };
const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
const orderDate = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' });

function DashboardCard({ className, ...props }) {
  return <SpotlightCard
    className={`dashboard-card ${className}`}
    theme="light"
    spotlightColor="#91a755"
    intensity={0.32}
    borderGlow={0.38}
    proximity={0}
    flare={false}
    {...props}
  />;
}

function OrderTable({ orders }) {
  return (
    <div className="dashboard-table-wrap" role="region" aria-label="Customer orders" tabIndex={0}>
      <table className="dashboard-table" role="table">
        <thead role="rowgroup"><tr role="row"><th scope="col">Order</th><th scope="col">Customer</th><th scope="col">Plan</th><th scope="col">Amount</th><th scope="col">Payment</th></tr></thead>
        <tbody role="rowgroup">
          {orders.map(order => (
            <tr key={order.id} role="row">
              <td role="cell"><span className="dashboard-cell-label" aria-hidden="true">Order</span><time dateTime={order.created_at}>{orderDate.format(new Date(order.created_at))}</time><small className="dashboard-reference" title={order.id}>{order.id}</small></td>
              <td role="cell">
                <span className="dashboard-cell-label" aria-hidden="true">Customer</span>
                <strong>{order.customer_name}</strong><small>{order.email}</small>
                {order.phone && <small>{order.phone}</small>}
                <details><summary>Delivery address</summary><div>{order.delivery_address}</div></details>
              </td>
              <td role="cell">
                <span className="dashboard-cell-label" aria-hidden="true">Plan</span>
                <strong>{plans[order.product].name}</strong>
                <small>{order.frequency === 'weekly' ? 'Weekly' : 'Fortnightly'}</small>
                {order.fruits.length > 0 && <small>{fruits.filter(fruit => order.fruits.includes(fruit.id)).map(fruit => fruit.name).join(', ')}</small>}
              </td>
              <td role="cell"><span className="dashboard-cell-label" aria-hidden="true">Amount</span>{money.format(order.amount_paise / 100)}</td>
              <td role="cell"><span className="dashboard-cell-label" aria-hidden="true">Payment</span><span className="payment-status" data-status={order.status}>{statusLabels[order.status]}</span>
                {order.razorpay_payment_id && <small>{order.razorpay_payment_id}</small>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Dashboard() {
  const [token, setToken] = useState('');
  const [result, setResult] = useState(null);
  const [filter, setFilter] = useState(initialFilter);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  function signOut() {
    setToken('');
    setResult(null);
    setFilter(initialFilter);
    setError('');
  }

  async function signIn(event) {
    event.preventDefault();
    if (loading) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    setError('');
    setLoading(true);
    try {
      const session = await signInOwner(fields.get('email').trim(), fields.get('password'));
      const dashboard = await loadDashboard(session, 'all', 1);
      setToken(session);
      setResult(dashboard);
    } catch (cause) {
      setError(cause.message);
    } finally {
      form.elements.password.value = '';
      setLoading(false);
    }
  }

  async function updateOrders(next) {
    if (loading) return;
    setError('');
    setLoading(true);
    try {
      const dashboard = await loadDashboard(token, next.status, next.page);
      setFilter(next);
      setResult(dashboard);
    } catch (cause) {
      if (cause.status === 401 || cause.status === 403) signOut();
      setError(cause.message);
    } finally {
      setLoading(false);
    }
  }

  const pageCount = result && Math.max(1, Math.ceil(result.count / result.pageSize));
  return (
    <>
      <header className="site-header">
        <div className="container dashboard-header">
          <Brand href="/" />
          {token
            ? <button className="button button-outline button-small" type="button" onClick={signOut} disabled={loading}>Sign out</button>
            : <a className="text-link" href="/">Back to menu</a>}
        </div>
      </header>
      <main className="container dashboard-page">
        <h1>Owner <em>dashboard.</em></h1>
        {!token ? (
          <DashboardCard className="dashboard-login" role="region" aria-labelledby="owner-signin">
            <h2 id="owner-signin">Owner sign-in</h2>
            <p>{commerceConfigured ? 'Sign in with your kayalsbowl owner account.' : 'Owner sign-in is awaiting setup.'}</p>
            <form onSubmit={signIn}>
              <fieldset className="customer-fields" disabled={loading || !commerceConfigured}>
                <label htmlFor="owner-email">Email address</label>
                <input id="owner-email" name="email" type="email" autoComplete="username" required />
                <label htmlFor="owner-password">Password</label>
                <input id="owner-password" name="password" type="password" autoComplete="current-password" required />
              </fieldset>
              {error && <p className="form-error" role="alert">{error}</p>}
              <button className="button button-primary form-submit" type="submit" disabled={loading || !commerceConfigured}>{loading ? 'Signing in…' : 'Sign in'}</button>
            </form>
          </DashboardCard>
        ) : (
          <>
            <section className="dashboard-metrics" aria-label="Order summary">
              <DashboardCard className="dashboard-metric"><dl><dt>Total orders</dt><dd>{result.summary.total}</dd></dl></DashboardCard>
              <DashboardCard className="dashboard-metric"><dl><dt>Awaiting payment</dt><dd>{result.summary.pending}</dd></dl></DashboardCard>
              <DashboardCard className="dashboard-metric"><dl><dt>Paid orders</dt><dd>{result.summary.paid}</dd></dl></DashboardCard>
              <DashboardCard className="dashboard-metric"><dl><dt>Captured payments</dt><dd>{money.format(result.summary.captured_paise / 100)}</dd></dl></DashboardCard>
            </section>
            <DashboardCard className="dashboard-orders" role="region" aria-labelledby="dashboard-orders-title" aria-busy={loading}>
              <div className="dashboard-order-header">
                <h2 id="dashboard-orders-title">Orders</h2>
                <div className="dashboard-filters">
                  <label htmlFor="order-status">Payment status</label>
                  <div className="select-wrap">
                    <select id="order-status" value={filter.status} onChange={event => updateOrders({ status: event.target.value, page: 1 })} disabled={loading}>
                      <option value="all">All statuses</option>
                      {Object.entries(statusLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                    </select>
                  </div>
                  <button className="button button-outline button-small" type="button" onClick={() => updateOrders(filter)} disabled={loading}>Refresh</button>
                </div>
              </div>
              {error && <p className="form-error" role="alert">{error}</p>}
              {result.orders.length ? <OrderTable orders={result.orders} /> : <p className="dashboard-empty">No orders match this view.</p>}
              {pageCount > 1 && (
                <div className="dashboard-pages">
                  <button className="button button-outline button-small" type="button" disabled={loading || filter.page <= 1} onClick={() => updateOrders({ ...filter, page: filter.page - 1 })}>Previous</button>
                  <span>Page {filter.page} of {pageCount}</span>
                  <button className="button button-outline button-small" type="button" disabled={loading || filter.page >= pageCount} onClick={() => updateOrders({ ...filter, page: filter.page + 1 })}>Next</button>
                </div>
              )}
            </DashboardCard>
          </>
        )}
      </main>
    </>
  );
}
