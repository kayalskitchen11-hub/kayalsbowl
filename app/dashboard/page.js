'use client';

import { useCallback, useRef, useState } from 'react';
import { Calendar03Icon, DashboardSquare01Icon, Logout01Icon, Menu01Icon, PackageOpenIcon, RefreshIcon,
  Settings02Icon, ShoppingBag01Icon, Store01Icon, UserCircleIcon, UserGroupIcon } from '@hugeicons/core-free-icons';
import Brand from '../brand';
import { commerceConfigured, loadDashboard, signInOwner } from '../commerce';
import { deliveryPinLink, fruits, orderSchedules, plans } from '../menu';
import DashboardOverview, { DashboardCard, DashboardIcon } from './overview';
import { CustomersPanel, OwnerAvatar, OwnerProfile, OwnerSettings } from './owner-panels';
import AnimatedContent from './react-bits/AnimatedContent';

const statusLabels = {
  paid: 'Paid',
  pending: 'Awaiting payment',
  details_saved: 'Details saved',
  setup_failed: 'Setup failed',
  creating: 'Preparing',
};
const initialFilter = { status: 'all', page: 1, days: 30 };
const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
const orderDate = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' });
const views = [
  { id: 'overview', label: 'Overview', title: 'Sales overview', icon: DashboardSquare01Icon },
  { id: 'orders', label: 'Orders', title: 'Orders', icon: ShoppingBag01Icon },
  { id: 'customers', label: 'Customers', title: 'Customers', icon: UserGroupIcon },
  { id: 'profile', label: 'Profile', title: 'Your profile', icon: UserCircleIcon },
  { id: 'settings', label: 'Settings', title: 'Settings', icon: Settings02Icon },
];

function DashboardSidebar({ view, profile, onView, onSignOut, loading }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <aside className="dashboard-sidebar" data-expanded={expanded}>
      <DashboardCard className="sidebar-panel">
        <div className="sidebar-header">
          <Brand href="/" />
          <button className="dashboard-action sidebar-toggle" type="button" aria-expanded={expanded}
            aria-controls="owner-navigation" onClick={() => setExpanded(!expanded)}>
            <DashboardIcon icon={Menu01Icon} size={18} /> Menu
          </button>
        </div>
        <div className="sidebar-content" id="owner-navigation">
          <nav aria-label="Dashboard views" className="sidebar-views">
            {views.map(item => (
              <button key={item.id} type="button" aria-current={view === item.id ? 'page' : undefined} onClick={() => {
                onView(item.id);
                setExpanded(false);
              }}>
                <DashboardIcon icon={item.icon} size={19} /> {item.label}
              </button>
            ))}
          </nav>
          <div className="sidebar-account">
            <div className="sidebar-profile"><OwnerAvatar profile={profile} />
              <div><strong>{profile.name || 'Store owner'}</strong><small>{profile.email}</small></div></div>
            <a className="dashboard-action" href="/"><DashboardIcon icon={Store01Icon} size={17} /> Storefront</a>
            <button className="dashboard-action" type="button" onClick={onSignOut} disabled={loading}>
              <DashboardIcon icon={Logout01Icon} size={17} /> Sign out
            </button>
          </div>
        </div>
      </DashboardCard>
    </aside>
  );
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
                <details>
                  <summary>{order.delivery_area ? `Delivery address · ${order.delivery_area}` : 'Delivery address'}</summary>
                  <div>{order.delivery_address}</div>
                  {typeof order.delivery_latitude === 'number' && typeof order.delivery_longitude === 'number' && (
                    <a href={deliveryPinLink(order.delivery_latitude, order.delivery_longitude)}
                      target="_blank" rel="noreferrer">Open delivery pin</a>
                  )}
                </details>
              </td>
              <td role="cell">
                <span className="dashboard-cell-label" aria-hidden="true">Plan</span>
                <strong>{plans[order.product].name}</strong>
                <small>{orderSchedules[order.frequency]}{order.delivery_count ? ` · ${order.delivery_count} deliveries` : ''}</small>
                {order.fruits.length > 0 && <small>{fruits.filter(fruit => order.fruits.includes(fruit.id)).map(fruit => fruit.name).join(', ')}</small>}
              </td>
              <td role="cell"><span className="dashboard-cell-label" aria-hidden="true">Amount</span>{money.format(order.amount_paise / 100)}
                {typeof order.gst_paise === 'number' && <small>Includes {money.format(order.gst_paise / 100)} GST</small>}</td>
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
  const [view, setView] = useState('overview');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const headingRef = useRef(null);

  const signOut = useCallback(() => {
    setToken('');
    setResult(null);
    setFilter(initialFilter);
    setView('overview');
    setError('');
    setNotice('');
  }, []);

  const sessionExpired = useCallback(message => {
    signOut();
    setError(message);
  }, [signOut]);

  async function signIn(event) {
    event.preventDefault();
    if (loading) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const session = await signInOwner(fields.get('email').trim(), fields.get('password'));
      const dashboard = await loadDashboard(session, initialFilter);
      setToken(session);
      setResult(dashboard);
    } catch (cause) {
      setError(cause.message);
    } finally {
      form.elements.password.value = '';
      setLoading(false);
    }
  }

  async function refreshDashboard(next) {
    if (loading) return;
    setError('');
    setLoading(true);
    try {
      setResult(await loadDashboard(token, next));
      setFilter(next);
    } catch (cause) {
      if (cause.status === 401 || cause.status === 403) signOut();
      setError(cause.message);
    } finally {
      setLoading(false);
    }
  }

  const pageCount = result && Math.max(1, Math.ceil(result.count / result.pageSize));
  const activeView = views.find(item => item.id === view);
  const profile = result?.profile ?? {};
  return (
    <div className="dashboard-shell" data-signed-in={Boolean(token)}>
      <div className="dashboard-frame" data-signed-in={Boolean(token)}>
        {token ? (
          <DashboardSidebar view={view} profile={profile} loading={loading} onSignOut={signOut} onView={next => {
            setView(next);
            requestAnimationFrame(() => headingRef.current?.focus());
          }} />
        ) : (
          <header className="dashboard-header">
            <Brand href="/" />
            <a className="dashboard-action" href="/"><DashboardIcon icon={Store01Icon} size={18} /> Storefront</a>
          </header>
        )}
        <main className="dashboard-page">
          {!token ? (
            <>
              <h1>Owner dashboard</h1>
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
                  {notice && <p className="dashboard-success" role="status">{notice}</p>}
                  <button className="dashboard-action dashboard-action-primary form-submit" type="submit" disabled={loading || !commerceConfigured}>{loading ? 'Signing in…' : 'Sign in'}</button>
                </form>
              </DashboardCard>
            </>
          ) : (
            <div aria-busy={loading}>
              <div className="dashboard-page-heading">
                <h1 ref={headingRef} tabIndex={-1}>{activeView.title}</h1>
                {(view === 'overview' || view === 'orders') && <div className="dashboard-toolbar">
                  {view === 'overview' && (
                    <div className="dashboard-period">
                      <DashboardIcon icon={Calendar03Icon} size={18} />
                      <select aria-label="Analytics period" value={filter.days} disabled={loading}
                        onChange={event => refreshDashboard({ ...filter, days: Number(event.target.value) })}>
                        <option value={7}>Last 7 days</option>
                        <option value={30}>Last 30 days</option>
                        <option value={90}>Last 90 days</option>
                      </select>
                    </div>
                  )}
                  <button className="dashboard-action dashboard-action-primary" type="button" onClick={() => refreshDashboard(filter)} disabled={loading}>
                    <DashboardIcon icon={RefreshIcon} size={18} /> {loading ? 'Refreshing…' : 'Refresh'}
                  </button>
                </div>}
              </div>
              {error && <p className="dashboard-error" role="alert">{error}</p>}
              <AnimatedContent key={view} trigger="mount" distance={7} initialOpacity={.86} duration={.22}>
              {view === 'overview' && <DashboardOverview summary={result.summary} lifetime={result.lifetime} />}
              {view === 'customers' && <CustomersPanel token={token} onExpired={sessionExpired} />}
              {view === 'profile' && <OwnerProfile profile={profile} token={token} onExpired={sessionExpired}
                onChange={next => setResult(current => current && { ...current, profile: next })} />}
              {view === 'settings' && <OwnerSettings token={token} onExpired={sessionExpired} onReset={() => {
                signOut();
                setNotice('Password updated. Sign in with your new password.');
              }} />}
              {view === 'orders' && (
                <DashboardCard className="dashboard-orders" role="region" aria-labelledby="dashboard-orders-title">
                  <div className="dashboard-order-header">
                    <h2 id="dashboard-orders-title">Order history</h2>
                    <div className="dashboard-filters">
                      <label htmlFor="order-status">Payment status</label>
                      <div className="select-wrap">
                        <select id="order-status" value={filter.status} onChange={event => refreshDashboard({ ...filter, status: event.target.value, page: 1 })} disabled={loading}>
                          <option value="all">All statuses</option>
                          {Object.entries(statusLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                        </select>
                      </div>
                    </div>
                  </div>
                  {result.orders.length ? <OrderTable orders={result.orders} /> : (
                    <div className="dashboard-empty">
                      <DashboardIcon icon={PackageOpenIcon} size={30} />
                      <strong>{filter.status === 'all' ? 'No orders yet' : 'No matching orders'}</strong>
                      <p>{filter.status === 'all' ? 'New checkout orders will appear here.' : 'Choose another payment status to see other orders.'}</p>
                    </div>
                  )}
                  {pageCount > 1 && (
                    <div className="dashboard-pages">
                      <button className="dashboard-action" type="button" disabled={loading || filter.page <= 1} onClick={() => refreshDashboard({ ...filter, page: filter.page - 1 })}>Previous</button>
                      <span>Page {filter.page} of {pageCount}</span>
                      <button className="dashboard-action" type="button" disabled={loading || filter.page >= pageCount} onClick={() => refreshDashboard({ ...filter, page: filter.page + 1 })}>Next</button>
                    </div>
                  )}
                </DashboardCard>
              )}
              </AnimatedContent>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
