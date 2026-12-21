import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';
import { accountLabel, auditLabel } from './audit.mjs';

const statusLabels = {
  AWAITING_APPROVAL: 'Pendiente de aprobación', NO_ELIGIBLE_QUOTE: 'Sin cotización apta',
  APPROVED: 'Aprobada', REJECTED: 'Rechazada', ORDERED: 'Orden emitida',
};
const eventLabels = {
  REQUESTED: 'Solicitud registrada', EVALUATED: 'Cotizaciones evaluadas',
  APPROVED: 'Aprobación humana', REJECTED: 'Rechazo humano', ORDERED: 'Orden simulada emitida',
};
const reasonLabels = {
  supplier_not_approved: 'Proveedor no homologado',
  delivery_deadline: 'Excede el plazo',
  budget_exceeded: 'Excede el presupuesto',
};
const money = (cents, currency = 'USD') => new Intl.NumberFormat('es-AR', { style: 'currency', currency, currencyDisplay: 'code' }).format(cents / 100);
const date = value => new Intl.DateTimeFormat('es-AR', { dateStyle:'short', timeStyle:'short' }).format(new Date(value));
const requestPath = id => '/api/requests/' + encodeURIComponent(id);

async function api(path, options = {}) {
  const r = await fetch(path, {
    method: options.body === undefined ? 'GET' : 'POST',
    credentials: 'same-origin',
    ...(options.body !== undefined && { headers: {'Content-Type': 'application/json'}, body: JSON.stringify(options.body) }),
    signal: options.signal,
  });
  const result = await r.json().catch(() => {
    throw new Error(options.body === undefined
      ? 'El servicio tarda en responder. Volvé a intentar en un momento.'
      : 'No se pudo confirmar la operación. Actualizá el tablero antes de repetirla.');
  });
  if (!r.ok) throw new Error(typeof result.detail === 'string' ? result.detail : 'Revisá los datos e intentá de nuevo.');
  return result;
}

function App() {
  const [auth, setAuth] = useState(null);
  const [records, setRecords] = useState([]);
  const [spend, setSpend] = useState([]);
  const [selected, setSelected] = useState('');
  const [reason, setReason] = useState('');
  const [running, setRunning] = useState(false);
  const [loading, setLoading] = useState(false);
  const [slow, setSlow] = useState(false);
  const busy = running || loading;
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const role = auth?.user?.role;
  const current = records.find(r => r.id === selected) ?? records[0];

  const waiting = busy || (!auth && !error);
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setSlow(true), 3000);
    return () => { clearTimeout(timer); setSlow(false); };
  }, [waiting]);

  useEffect(() => {
    const controller = new AbortController();
    api('/api/auth/session', {signal: controller.signal}).then(setAuth).catch(e => { if (e.name !== 'AbortError') setError(e.message); });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    if (!auth?.user) return;
    const controller = new AbortController();
    setLoading(true);
    api('/api/dashboard', {signal:controller.signal})
      .then(data => { setRecords(data.records); setSpend(data.spend); })
      .catch(e => { if (e.name !== 'AbortError') setError(e.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [auth?.user]);
  useEffect(() => { setReason(''); }, [current?.id]);

  async function run(action) {
    setRunning(true); setError(''); setMessage('');
    try { await action(); } catch (e) { setError(e.message); } finally { setRunning(false); }
  }
  function update(record) {
    setRecords(before => [record, ...before.filter(r => r.id !== record.id)]);
    setSelected(record.id);
  }
  async function refresh() {
    const data = await api('/api/dashboard');
    setRecords(data.records); setSpend(data.spend);
  }
  async function login(roleName) {
    setAuth(await api('/api/auth/demo', {body:{role:roleName}}));
  }
  async function logout() {
    const response = await api('/api/auth/logout', {body:{}});
    setRecords([]); setSpend([]); setSelected(''); setAuth(response);
  }
  async function submit(e) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const next = await api('/api/requests', {body:{text:f.get('text'),budget_cents:Math.round(Number(f.get('budget'))*100),max_delivery_days:Number(f.get('days'))}});
    update(next);
    setMessage('Solicitud guardada. Revisá las cotizaciones y la política aplicada.');
  }
  async function decide(approve) {
    update(await api(requestPath(current.id)+'/decision',{body:{approve,reason}}));
    setReason(''); setMessage(approve?'Aprobación registrada. El comprador ya puede emitir la orden.':'Rechazo registrado. No se puede emitir una orden.');
  }
  async function issue() {
    await api(requestPath(current.id)+'/order',{body:{}});
    const [updated,total] = await Promise.all([api(requestPath(current.id)),api('/api/spend')]);
    update(updated); setSpend(total); setMessage('Orden simulada registrada. No se envió a un proveedor.');
  }

  return <>
    <header className="mast"><div className="shell top">
      <div className="brand"><span aria-hidden="true">▦</span><div>Compras <small>ORQUESTADOR</small></div></div>
      <div className="actions"><span className="pill simulation">Simulación</span>{role && <><span className="identity">{accountLabel(role, auth.user.id, auth.user.name)}</span><button className="quiet" disabled={busy} onClick={()=>run(logout)}>Cerrar sesión</button></>}</div>
    </div></header>
    <main className="shell">
      <section className="intro"><p className="eyebrow">Demo de portfolio · v0.5.0</p><h1>De la solicitud a la orden</h1><p>Compará cotizaciones, revisá la política y registrá una decisión humana. No se realizan compras reales.</p></section>
      {slow && waiting && <p className="feedback" role="status">El servicio se está activando. Puede tardar cerca de un minuto. No hace falta repetir la acción.</p>}
      {error && <p role="alert" className="feedback err">{error}</p>}{message && <p role="status" className="feedback">{message}</p>}
      {!auth ? (error ? <button className="quiet" onClick={() => window.location.reload()}>Reintentar</button> : <p>Cargando sesión…</p>) : !role ? <section className="panel login"><h2>Ingresá al tablero</h2><p>{auth.mode==='demo'?'Usá dos identidades ficticias para recorrer el flujo sin credenciales.':'Iniciá sesión con tu cuenta de Google habilitada.'}</p>
        <div className="actions">{auth.mode==='demo'?<><button disabled={busy} onClick={()=>run(()=>login('buyer'))}>Entrar como comprador</button><button className="quiet" disabled={busy} onClick={()=>run(()=>login('approver'))}>Entrar como aprobador</button></>:<a className="button" href="/api/auth/google">Continuar con Google</a>}</div>
      </section> : <div className="workspace">
        <aside>
          {role==='buyer' && <section className="panel"><p className="eyebrow">01 · INGRESO</p><h2>Nueva solicitud</h2><form onSubmit={e=>{e.preventDefault();run(()=>submit(e));}}>
            <label>¿Qué necesitás?<input name="text" required maxLength={300} defaultValue="necesito 20 notebooks"/></label>
            <div className="fields"><label>Máximo (USD)<input name="budget" type="number" required min="0.01" max="10000000000" step=".01" defaultValue="17000"/></label>
            <label>Plazo (días)<input name="days" type="number" required min="1" max="365" defaultValue="10"/></label></div>
            <button disabled={busy}>Comparar cotizaciones</button>
          </form></section>}
          <section className="panel"><div className="split"><h2>Solicitudes</h2><button className="quiet refresh" disabled={busy} onClick={()=>run(refresh)}>Actualizar</button></div>{loading ? <p>Cargando solicitudes…</p> : !records.length ? <p>No hay solicitudes visibles.</p> : <ul className="record-list">{records.map(r=><li key={r.id}><button className="record" aria-pressed={r.id===current?.id} onClick={()=>{setSelected(r.id);setError('');setMessage('');}}><strong>{r.request.quantity} {r.request.item}</strong><span>{statusLabels[r.status]}</span><small>{r.id.slice(0,8)}</small></button></li>)}</ul>}</section>
        </aside>
        <div className="detail">
          {current ? <>
            <section className="panel" aria-labelledby="case-title">
              <div className="split"><div><p className="eyebrow">02 · COMPARACIÓN</p><h2 id="case-title">{current.request.quantity} {current.request.item}</h2></div><span className="pill">{statusLabels[current.status]}</span></div>
              <p>Presupuesto: <strong>{money(current.request.budget_cents)}</strong> · Entrega máxima: <strong>{current.request.max_delivery_days} días</strong></p>
              <div className="quotes">{current.quotes.map(q=><article className={q.supplier===current.recommendation?.supplier?'quote recommended':'quote'} key={q.supplier}><div><h3>{q.supplier}</h3><span>{money(q.total_cents, q.currency)} · {q.delivery_days} días</span></div><span className="quote-note">{q.exclusions.length?q.exclusions.map(e=>reasonLabels[e]??e).join(' · '):q.supplier===current.recommendation?.supplier?'Recomendado':'Cumple política'}</span></article>)}</div>
              {!current.recommendation && <p>Ningún proveedor cumple la política. No se puede emitir una orden.</p>}
            </section>
            <section className="panel" aria-labelledby="review-title"><p className="eyebrow">03 · REVISIÓN HUMANA</p><h2 id="review-title">Decisión y orden</h2>
              {current.status==='AWAITING_APPROVAL' && (role==='approver' ? <><label>Motivo de la decisión<textarea value={reason} onChange={e=>setReason(e.target.value)} maxLength={300} rows="2"/></label><div className="actions"><button disabled={busy||!reason.trim()} onClick={()=>run(()=>decide(true))}>Aprobar</button><button className="quiet" disabled={busy||!reason.trim()} onClick={()=>run(()=>decide(false))}>Rechazar</button></div></> : <p>Esperando la decisión de otra persona.{auth.mode === 'demo' ? ' En modo demo, cerrá sesión y entrá como aprobador.' : ''}</p>)}
              {current.status==='APPROVED' && (role==='buyer' ? <button disabled={busy} onClick={()=>run(issue)}>Emitir orden simulada</button> : <p>La solicitud ya está aprobada. La orden la emite el comprador.</p>)}
              {current.order && <div className="order"><strong>Orden simulada · {current.order.supplier}</strong><span>{money(current.order.total_cents, current.order.currency)}</span><code>{current.order.id}</code></div>}
              {['REJECTED','NO_ELIGIBLE_QUOTE'].includes(current.status) && <p>Este caso terminó sin orden.</p>}
            </section>
            <section className="panel"><p className="eyebrow">04 · AUDITORÍA</p><h2>Historial del flujo</h2><ol className="timeline">{current.events.map(e=><li key={`${e.event}-${e.at}`}><strong>{eventLabels[e.event]??e.event}</strong><span>{auditLabel(e, current.requested_by)} · {date(e.at)}</span>{e.reason&&<span>{e.reason}</span>}</li>)}</ol></section>
          </> : <section className="panel placeholder"><h2>Tu flujo está listo para empezar</h2><p>{role==='buyer'?'Creá una solicitud para comparar ofertas.':'Cuando un comprador envíe una solicitud, aparecerá acá al actualizar el tablero.'}</p></section>}
          <section className="panel"><p className="eyebrow">DATOS · DUCKDB</p><h2>Gasto simulado por proveedor</h2>{!spend.length?<p>Todavía no hay órdenes visibles.</p>:<ul className="quote-list">{spend.map(x=><li key={`${x.supplier}-${x.currency}`}><strong>{x.supplier}</strong><span>{x.orders} orden(es) · {money(x.total_cents, x.currency)}</span></li>)}</ul>}</section>
        </div>
      </div>}
    </main>
    <footer className="shell">Catálogo sintético · Sin ERP, pagos ni proveedores reales.</footer>
  </>;
}

createRoot(document.getElementById('root')).render(<App />);
