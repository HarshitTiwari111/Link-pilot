import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { BarChart } from '../components/Common.jsx';

export default function Dashboard() {
  const [d, setD] = useState(null);

  useEffect(() => {
    api('/dashboard').then(setD).catch(() => setD(null));
  }, []);

  if (!d) return <div className="muted">Loading...</div>;

  return (
    <>
      <h1>Dashboard</h1>
      <div className="cards">
        <div className="card"><div className="k">Total links</div><div className="v">{d.total}</div></div>
        <div className="card"><div className="k">Active links</div><div className="v">{d.active}</div></div>
        <div className="card"><div className="k">Today's clicks</div><div className="v">{d.todayClicks}</div></div>
      </div>
      <div className="box">
        <h2>Clicks, last 7 days</h2>
        <BarChart data={d.days.map((x) => ({ label: x.day.slice(5), value: x.clicks }))} />
      </div>
    </>
  );
}
