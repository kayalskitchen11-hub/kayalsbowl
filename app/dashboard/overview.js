'use client';

import { createElement, useEffect, useRef } from 'react';
import { ShoppingBag01Icon, CheckmarkCircle02Icon, UserGroupIcon, Wallet01Icon } from '@hugeicons/core-free-icons';
import SpotlightCard from './react-bits/SpotlightCard';
import CountUp from './react-bits/CountUp';

const formatMoney = new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2,
});
const shortDate = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const axisMoney = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', notation: 'compact', maximumFractionDigits: 1 });
const planLabels = [
  ['bowl', 'Fruit bowl', 'violet'],
  ['duo', 'Fresh Duo', 'jade'],
  ['water', 'Detox water', 'peach'],
];

export function DashboardIcon({ icon, size = 20 }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" aria-hidden="true">
      {icon.map(([tag, attributes], index) => createElement(tag, { ...attributes, key: index }))}
    </svg>
  );
}

export function DashboardCard({ className, ...props }) {
  return <SpotlightCard className={`dashboard-panel ${className}`} theme="light" spotlightColor="#8597dd"
    intensity={0.20} borderGlow={0.26} proximity={0} flare={false} {...props} />;
}

function MetricCard({ title, value, note, icon, tone }) {
  return (
    <DashboardCard className="dashboard-metric" data-tone={tone}>
      <div className="metric-header">
        <span className="metric-icon"><DashboardIcon icon={icon} size={23} /></span>
        <h2>{title}</h2>
      </div>
      <p className="metric-value">{typeof value === 'number'
        ? <CountUp to={value} duration={.58} trigger="load" separator="," /> : value}</p>
      <p className="metric-note">{note}</p>
    </DashboardCard>
  );
}

function ProductChart({ products }) {
  const counts = planLabels.map(([id]) => products?.[id] ?? 0);
  const maximum = Math.max(1, ...counts);

  return (
    <DashboardCard className="dashboard-chart" role="region" aria-labelledby="product-chart-title">
      <div className="chart-header"><h2 id="product-chart-title">Orders by plan</h2></div>
      <ul className="plan-chart">
        {planLabels.map(([id, label, tone], index) => (
          <li className="plan-chart-item" key={id} data-tone={tone}>
            <div className="plan-track">
              <div className="plan-bar" style={{ '--bar-height': `${counts[index] / maximum * 100}%` }} data-short={counts[index] / maximum < 0.18}>
                <strong>{counts[index]}</strong>
              </div>
            </div>
            <span>{label}</span>
          </li>
        ))}
      </ul>
    </DashboardCard>
  );
}

function PaymentChart({ total, paid, pending }) {
  const segments = [
    { label: 'Paid', count: paid, color: '#208e75' },
    { label: 'Awaiting payment', count: pending, color: '#6554d9' },
    { label: 'Preparing or failed', count: Math.max(0, total - paid - pending), color: '#d67253' },
  ];
  let end = 0;
  const stops = total ? segments.filter(segment => segment.count > 0).map(segment => {
    const start = end;
    end += segment.count / total * 100;
    return `${segment.color} ${start}% ${Math.min(end, 100)}%`;
  }) : [];

  return (
    <DashboardCard className="dashboard-chart" role="region" aria-labelledby="payment-chart-title">
      <div className="chart-header"><h2 id="payment-chart-title">Payment status</h2></div>
      <div className="payment-donut" style={{ backgroundImage: stops.length ? `conic-gradient(${stops.join(', ')})` : undefined }}>
        <div><strong>{total}</strong><span>{total === 1 ? 'Order' : 'Orders'}</span></div>
      </div>
      <ul className="payment-legend">
        {segments.map(({ label, count, color }) => (
          <li key={label}>
            <span className="chart-dot" style={{ background: color }} aria-hidden="true" />
            <span>{label}</span>
            <strong>{count}</strong>
          </li>
        ))}
      </ul>
    </DashboardCard>
  );
}

const orderSeries = [
  { key: 'total', label: 'Orders', color: '#6554d9' },
  { key: 'paid', label: 'Paid orders', color: '#208e75' },
];
const earningsSeries = [{ key: 'captured_paise', label: 'Captured payments', color: '#208e75' }];

function drawTrend(canvas, days, series) {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) return;
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const chart = canvas.getContext('2d');
  if (!chart) return;
  chart.scale(ratio, ratio);

  const yMin = 12;
  const xMax = width - 8;
  const yMax = height - 16;
  const maximum = Math.max(0, ...days.flatMap(day => series.map(({ key }) => day[key] ?? 0)));
  const ceiling = Math.max(3, Math.ceil(maximum / 3) * 3);
  const earnings = series === earningsSeries;
  const scaleLabel = value => earnings ? axisMoney.format(value / 100) : String(value);
  chart.font = '11px "DM Sans", sans-serif';
  chart.fillStyle = '#58677b';
  chart.textBaseline = 'middle';
  const xMin = Math.max(26, Math.ceil(chart.measureText(scaleLabel(ceiling)).width) + 15);
  const x = index => xMin + (xMax - xMin) * index / Math.max(1, days.length - 1);
  const y = count => yMax - (yMax - yMin) * count / ceiling;

  chart.strokeStyle = '#e2e6f0';
  chart.setLineDash([4, 4]);
  for (let index = 0; index <= 3; index++) {
    const lineY = y(index * ceiling / 3);
    chart.beginPath();
    chart.moveTo(xMin, lineY);
    chart.lineTo(xMax, lineY);
    chart.stroke();
    if (maximum) chart.fillText(scaleLabel(index * ceiling / 3), 5, lineY);
  }
  if (!maximum) return;

  chart.setLineDash([]);
  chart.lineJoin = 'round';
  chart.lineCap = 'round';
  chart.lineWidth = 2.5;
  for (const { key, color } of series) {
    chart.strokeStyle = color;
    chart.beginPath();
    days.forEach((day, index) => {
      if (index === 0) chart.moveTo(x(index), y(day[key] ?? 0));
      else chart.lineTo(x(index), y(day[key] ?? 0));
    });
    chart.stroke();
  }
}

function TrendChart({ id, title, days, series, summary, empty }) {
  const canvas = useRef(null);
  useEffect(() => {
    const element = canvas.current;
    const draw = () => drawTrend(element, days, series);
    const observer = new ResizeObserver(draw);
    observer.observe(element);
    draw();
    return () => observer.disconnect();
  }, [days, series]);

  const markers = days.length > 1
    ? [...new Set([0, Math.round((days.length - 1) / 2), days.length - 1])].map(index => days[index].day)
    : days.map(day => day.day);

  return (
    <DashboardCard className="dashboard-chart" role="region" aria-labelledby={id}>
      <div className="chart-header"><h2 id={id}>{title}</h2></div>
      <div className="trend-legend">
        {series.map(({ key, label, color }) => <span key={key}><i className="chart-dot" style={{ background: color }} />{label}</span>)}
      </div>
      <div className="trend-plot">
        <canvas ref={canvas} role="img" aria-label={summary} />
        {empty && <p className="chart-empty">{empty}</p>}
      </div>
      <div className="trend-axis">{markers.map(day => <span key={day}>{shortDate.format(new Date(`${day}T00:00:00Z`))}</span>)}</div>
    </DashboardCard>
  );
}

export default function DashboardOverview({ summary, lifetime }) {
  const { total, paid, pending, captured_paise, products, daily = [] } = summary;
  const paidShare = total ? Math.round(paid / total * 100) : 0;
  return (
    <>
      <section className="dashboard-metrics" aria-label="Order summary">
        <MetricCard title="Total earnings" value={lifetime ? formatMoney.format(lifetime.captured_paise / 100) : '—'}
          note={`${formatMoney.format(captured_paise / 100)} in this period`} icon={Wallet01Icon} tone="jade" />
        <MetricCard title="Total orders" value={total} note={`${pending} awaiting payment`} icon={ShoppingBag01Icon} tone="violet" />
        <MetricCard title="Paid orders" value={paid} note={total ? `${paidShare}% of orders paid` : 'No orders yet'} icon={CheckmarkCircle02Icon} tone="peach" />
        <MetricCard title="Customers" value={lifetime?.customers ?? '—'} note="Unique checkout emails" icon={UserGroupIcon} tone="blue" />
      </section>
      <section className="dashboard-charts" aria-label="Order analytics">
        <TrendChart id="earnings-trend-title" title="Earnings over time" days={daily} series={earningsSeries}
          summary={`Daily captured payments, totaling ${formatMoney.format(captured_paise / 100)} in this period.`}
          empty={!captured_paise && 'No captured payments in this period'} />
        <TrendChart id="orders-trend-title" title="Order activity" days={daily} series={orderSeries}
          summary={`Daily order activity. ${total} orders, including ${paid} paid.`} empty={!total && 'No orders in this period'} />
        <ProductChart products={products} />
        <PaymentChart total={total} paid={paid} pending={pending} />
      </section>
    </>
  );
}
