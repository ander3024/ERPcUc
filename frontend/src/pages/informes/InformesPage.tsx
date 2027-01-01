import { useState, useEffect, useMemo, Component, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BarChart3, TrendingUp, Download, Calendar, AlertTriangle, Euro, Package, Printer, ArrowUpDown, Users, ShoppingCart, Clock, Wallet, FileText, BookOpen } from 'lucide-react';

class InformesErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean; error: string }> {
  state = { hasError: false, error: '' };
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="p-12 text-center">
          <AlertTriangle className="w-12 h-12 mx-auto mb-3 text-red-400 opacity-60" />
          <p className="text-white font-semibold mb-1">Error al renderizar el informe</p>
          <p className="text-slate-500 text-sm mb-4">{this.state.error}</p>
          <button onClick={() => this.setState({ hasError: false, error: '' })}
            className="text-indigo-400 hover:text-indigo-300 text-sm underline">Reintentar</button>
        </div>
      );
    }
    return this.props.children;
  }
}

const API = '/api';
const fmt = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(n || 0);
const fmtDate = (d: string) => d ? new Date(d).toLocaleDateString('es-ES') : '-';
const fmtNum = (n: number) => new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 }).format(n || 0);

const downloadCSV = (data: string, filename: string) => {
  const blob = new Blob(['\ufeff' + data], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
};

const mesesNombres = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];

function StatCard({ label, value, color }: { label: string; value: string | number; color: string }) {
  return (
    <div className="bg-slate-900 rounded-xl p-4 border border-slate-800">
      <div className="text-slate-400 text-xs mb-1">{label}</div>
      <div className={'text-lg font-bold ' + color}>{value}</div>
    </div>
  );
}

function TableWrapper({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div className="bg-slate-900 rounded-xl border border-slate-800 overflow-hidden">
      <div className="p-4 border-b border-slate-800 flex items-center justify-between">
        <h3 className="text-white font-semibold">{title}</h3>
        {subtitle && <span className="text-slate-400 text-sm">{subtitle}</span>}
      </div>
      <div className="overflow-x-auto">{children}</div>
    </div>
  );
}

export default function InformesPage() {
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') || 'ventas';
  const setTab = (t: string) => setSp({ tab: t });
  const [year, setYear] = useState(new Date().getFullYear());
  const [trimestre, setTrimestre] = useState(Math.ceil((new Date().getMonth() + 1) / 3));
  const [mes, setMes] = useState(0);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const token = localStorage.getItem('accessToken');
  const headers: Record<string, string> = { Authorization: 'Bearer ' + token };

  // Vencimientos filters
  const [vDesde, setVDesde] = useState(() => { const d = new Date(); d.setMonth(d.getMonth() - 3); return d.toISOString().slice(0, 10); });
  const [vHasta, setVHasta] = useState(() => new Date().toISOString().slice(0, 10));
  const [vEstado, setVEstado] = useState('');
  const [vClienteId, setVClienteId] = useState('');
  const [clientes, setClientes] = useState<any[]>([]);

  const cargar = async () => {
    setLoading(true);
    setData(null);
    try {
      let url = '';
      if (tab === 'ventas') url = API + '/informes/ventas?year=' + year + '&mes=' + mes;
      else if (tab === 'cobros') url = API + '/informes/cobros-pagos?year=' + year;
      else if (tab === 'stock') url = API + '/informes/stock';
      else if (tab === 'iva') url = API + '/informes/iva-trimestral?year=' + year + '&trimestre=' + trimestre;
      else if (tab === 'modelo303') url = API + '/informes/modelo-303?year=' + year + '&trimestre=' + trimestre;
      else if (tab === 'vencimientos') {
        url = API + '/informes/vencimientos?desde=' + vDesde + '&hasta=' + vHasta;
        if (vEstado) url += '&estado=' + vEstado;
        if (vClienteId) url += '&clienteId=' + vClienteId;
      }
      else if (tab === 'cartera') url = API + '/informes/cartera-cobros';
      else if (tab === 'modelo347') url = API + '/informes/modelo-347?year=' + year;
      else if (tab === 'modelo349') url = API + '/informes/modelo-349?year=' + year + '&trimestre=' + trimestre;
      else if (tab === 'libros') {
        const [emitidas, recibidas] = await Promise.all([
          fetch(API + '/informes/libro-facturas-emitidas?year=' + year + '&trimestre=' + trimestre, { headers }).then(r => r.ok ? r.json() : null),
          fetch(API + '/informes/libro-facturas-recibidas?year=' + year + '&trimestre=' + trimestre, { headers }).then(r => r.ok ? r.json() : null),
        ]);
        setData({ emitidas, recibidas });
        setLoading(false);
        return;
      }
      const r = await fetch(url, { headers });
      if (r.ok) setData(await r.json());
    } catch { setData(null); } finally { setLoading(false); }
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { cargar(); }, [tab, year, trimestre, mes, vDesde, vHasta, vEstado, vClienteId]);

  // Fetch clientes for vencimientos filter
  useEffect(() => {
    fetch(API + '/clientes?limit=100', { headers })
      .then(r => r.ok ? r.json() : { data: [] })
      .then(res => setClientes(res.data || res || []))
      .catch(() => setClientes([]));
  }, []);

  const exportarCSV = async (tipo: string) => {
    try {
      let url = API + '/informes/exportar-csv?tipo=' + tipo + '&year=' + year;
      if (tipo === 'iva') url += '&trimestre=' + trimestre;
      const r = await fetch(url, { headers });
      if (r.ok) {
        const text = await r.text();
        const filename = tipo + '_' + year + (tipo === 'iva' ? '_T' + trimestre : '') + '.csv';
        downloadCSV(text, filename);
      }
    } catch { /* silently fail */ }
  };

  const imprimirIVA = () => {
    if (!data) return;
    const rowsEmitidas = (data.facturas || []).map((f: any) =>
      '<tr><td>' + (f.numeroCompleto || '') + '</td><td>' + fmtDate(f.fechaEmision) + '</td>' +
      '<td>' + (f.cliente || '') + '</td><td>' + (f.cifNif || '') + '</td>' +
      '<td style="text-align:right">' + fmt(f.baseImponible) + '</td>' +
      '<td style="text-align:right">' + fmt(f.totalIva) + '</td>' +
      '<td style="text-align:right">' + fmt(f.totalIrpf) + '</td>' +
      '<td style="text-align:right">' + fmt(f.total) + '</td></tr>'
    ).join('');
    const rowsRecibidas = (data.libroRecibidas || []).map((f: any) =>
      '<tr><td>' + (f.numero || '') + '</td><td>' + fmtDate(f.fechaEmision) + '</td>' +
      '<td>' + (f.proveedor || '') + '</td><td>' + (f.cifNif || '') + '</td>' +
      '<td style="text-align:right">' + fmt(f.baseImponible) + '</td>' +
      '<td style="text-align:right">' + fmt(f.totalIva) + '</td>' +
      '<td style="text-align:right">' + fmt(f.total) + '</td></tr>'
    ).join('');
    const html = '<html><head><meta charset="UTF-8"><title>IVA Trimestral</title>' +
      '<style>body{font-family:Arial;padding:20px;font-size:12px}table{width:100%;border-collapse:collapse;margin-bottom:30px}' +
      'th{background:#f3f4f6;padding:6px;text-align:left;border-bottom:2px solid #ccc}' +
      'td{padding:5px;border-bottom:1px solid #eee}h1{font-size:18px}h2{font-size:14px;color:#666}' +
      '.resumen{background:#f9fafb;padding:16px;border-radius:8px;margin-bottom:20px;display:grid;grid-template-columns:repeat(4,1fr);gap:12px}' +
      '.kpi{text-align:center}.kpi .valor{font-size:18px;font-weight:bold;color:#1e40af}.kpi .label{font-size:11px;color:#666}' +
      '</style></head><body>' +
      '<h1>Libro de IVA - ' + year + ' T' + trimestre + '</h1>' +
      '<h2>Periodo: ' + mesesNombres[data.mesInicio - 1] + ' - ' + mesesNombres[data.mesFin - 1] + ' ' + year + '</h2>' +
      '<div class="resumen">' +
      '<div class="kpi"><div class="valor">' + fmt(data.resumen?.totalIva) + '</div><div class="label">IVA repercutido</div></div>' +
      '<div class="kpi"><div class="valor">' + fmt(data.resumen?.totalIvaRecibidas) + '</div><div class="label">IVA soportado</div></div>' +
      '<div class="kpi"><div class="valor">' + fmt(data.resumen?.liquidacion) + '</div><div class="label">Liquidacion</div></div>' +
      '<div class="kpi"><div class="valor">' + (data.resumen?.numFacturas + data.resumen?.numFacturasRecibidas) + '</div><div class="label">Total facturas</div></div>' +
      '</div>' +
      '<h2>Facturas emitidas</h2>' +
      '<table><thead><tr><th>Numero</th><th>Fecha</th><th>Cliente</th><th>CIF/NIF</th><th>Base</th><th>IVA</th><th>IRPF</th><th>Total</th></tr></thead>' +
      '<tbody>' + rowsEmitidas + '</tbody></table>' +
      '<h2>Facturas recibidas</h2>' +
      '<table><thead><tr><th>Numero</th><th>Fecha</th><th>Proveedor</th><th>CIF/NIF</th><th>Base</th><th>IVA</th><th>Total</th></tr></thead>' +
      '<tbody>' + rowsRecibidas + '</tbody></table>' +
      '</body></html>';
    const w = window.open('', '_blank', 'width=1000,height=700');
    if (w) { w.document.write(html); w.document.close(); setTimeout(() => w.print(), 500); }
  };

  const tabs = [
    { id: 'ventas', label: 'Ventas', icon: TrendingUp },
    { id: 'cobros', label: 'Cobros y Pagos', icon: ArrowUpDown },
    { id: 'stock', label: 'Stock', icon: Package },
    { id: 'iva', label: 'IVA Trimestral', icon: Euro },
    { id: 'modelo303', label: 'Modelo 303', icon: FileText },
    { id: 'vencimientos', label: 'Vencimientos', icon: Clock },
    { id: 'cartera', label: 'Cartera cobros', icon: Wallet },
    { id: 'libros', label: 'Libros oficiales', icon: BookOpen },
    { id: 'modelo347', label: 'Modelo 347', icon: Users },
    { id: 'modelo349', label: 'Modelo 349', icon: Euro },
  ];

  // ============================================
  // RENDER
  // ============================================
  return (
    <div className="p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <BarChart3 className="w-6 h-6 text-indigo-400" />Informes
        </h1>
        <p className="text-slate-400 text-sm mt-1">Informes de gestion, fiscales y de stock</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 mb-6 border-b border-slate-800 pb-2">
        {tabs.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ' +
              (tab === t.id ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-800')}>
            <t.icon className="w-4 h-4" />{t.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-slate-900 rounded-xl p-4 border border-slate-800 mb-6 flex items-center gap-4 flex-wrap">
        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-slate-400" />
          <label className="text-slate-400 text-sm">Ano:</label>
          <select className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-white"
            value={year} onChange={e => setYear(parseInt(e.target.value))}>
            {[2024, 2025, 2026, 2027].map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
        {(tab === 'iva' || tab === 'modelo303' || tab === 'libros' || tab === 'modelo349') && (
          <div className="flex items-center gap-2">
            <label className="text-slate-400 text-sm">Trimestre:</label>
            <select className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-white"
              value={trimestre} onChange={e => setTrimestre(parseInt(e.target.value))}>
              <option value={1}>T1 - Ene/Feb/Mar</option>
              <option value={2}>T2 - Abr/May/Jun</option>
              <option value={3}>T3 - Jul/Ago/Sep</option>
              <option value={4}>T4 - Oct/Nov/Dic</option>
            </select>
          </div>
        )}
        {tab === 'ventas' && (
          <div className="flex items-center gap-2">
            <label className="text-slate-400 text-sm">Mes:</label>
            <select className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-white"
              value={mes} onChange={e => setMes(parseInt(e.target.value))}>
              <option value={0}>Todo el ano</option>
              {mesesNombres.map((m, i) => <option key={i + 1} value={i + 1}>{m}</option>)}
            </select>
          </div>
        )}
        {tab === 'vencimientos' && (
          <>
            <div className="flex items-center gap-2">
              <label className="text-slate-400 text-sm">Desde:</label>
              <input type="date" className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-white"
                value={vDesde} onChange={e => setVDesde(e.target.value)} />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-slate-400 text-sm">Hasta:</label>
              <input type="date" className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-white"
                value={vHasta} onChange={e => setVHasta(e.target.value)} />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-slate-400 text-sm">Estado:</label>
              <select className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-white"
                value={vEstado} onChange={e => setVEstado(e.target.value)}>
                <option value="">Todos</option>
                <option value="PENDIENTE">Pendiente</option>
                <option value="VENCIDO">Vencido</option>
                <option value="PAGADO">Pagado</option>
                <option value="PAGADO_PARCIAL">Pagado parcial</option>
              </select>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-slate-400 text-sm">Cliente:</label>
              <select className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-white"
                value={vClienteId} onChange={e => setVClienteId(e.target.value)}>
                <option value="">Todos</option>
                {clientes.map((c: any) => <option key={c.id} value={c.id}>{c.nombre || c.razonSocial}</option>)}
              </select>
            </div>
          </>
        )}
        <div className="ml-auto flex items-center gap-2">
          {tab === 'iva' && data && (
            <button onClick={imprimirIVA}
              className="flex items-center gap-2 bg-slate-700 hover:bg-slate-600 text-white px-4 py-1.5 rounded-lg text-sm font-medium">
              <Printer className="w-4 h-4" />Imprimir / PDF
            </button>
          )}
          {data && tab !== 'vencimientos' && (
            <button onClick={() => exportarCSV(tab === 'cobros' ? 'cobros' : tab)}
              className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-1.5 rounded-lg text-sm font-medium">
              <Download className="w-4 h-4" />Exportar CSV
            </button>
          )}
        </div>
      </div>

      {loading && <div className="p-12 text-center text-slate-400">Cargando informe...</div>}

      <InformesErrorBoundary>
      {/* ============================================ */}
      {/* TAB: VENTAS */}
      {/* ============================================ */}
      {!loading && tab === 'ventas' && data && (
        <div className="space-y-6">
          <div className="grid grid-cols-4 gap-4">
            <StatCard label="Total facturado" value={fmt(data.resumen?.totalFacturado)} color="text-green-400" />
            <StatCard label="Base imponible" value={fmt(data.resumen?.totalBase)} color="text-white" />
            <StatCard label="Num. facturas" value={data.resumen?.numFacturas || 0} color="text-blue-400" />
            <StatCard label="Media por factura" value={fmt(data.resumen?.mediaFactura)} color="text-purple-400" />
          </div>

          {/* Monthly bar chart */}
          {data.porMes?.length > 0 && (
            <div className="bg-slate-900 rounded-xl border border-slate-800 p-4">
              <h3 className="text-white font-semibold mb-4">Ventas por mes {year}</h3>
              <div className="flex items-end gap-2" style={{ height: 200 }}>
                {Array.from({ length: 12 }, (_, i) => {
                  const porMes = Array.isArray(data.porMes) ? data.porMes : [];
                  const mesData = porMes.find((m: any) => m.mes === i + 1);
                  const total = mesData?.total || 0;
                  const maxTotal = Math.max(...porMes.map((x: any) => x.total), 1);
                  const pct = (total / maxTotal) * 100;
                  return (
                    <div key={i} className="flex-1 flex flex-col items-center gap-1">
                      <div className="text-xs text-slate-400 whitespace-nowrap">{total > 0 ? fmtNum(total) : ''}</div>
                      <div className="w-full flex items-end" style={{ height: 160 }}>
                        <div className="w-full bg-indigo-600 rounded-t transition-all hover:bg-indigo-500"
                          style={{ height: pct + '%', minHeight: total > 0 ? 4 : 0 }}
                          title={mesesNombres[i] + ': ' + fmt(total)} />
                      </div>
                      <div className="text-xs text-slate-500">{mesesNombres[i].substring(0, 3)}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Top clientes */}
          {data.topClientes?.length > 0 && (
            <TableWrapper title="Top 10 clientes" subtitle={data.topClientes.length + ' clientes'}>
              <table className="w-full">
                <thead><tr className="border-b border-slate-800">
                  {['#', 'Cliente', 'Facturas', 'Total'].map(h =>
                    <th key={h} className="text-left text-slate-400 text-xs font-medium px-3 py-3">{h}</th>
                  )}
                </tr></thead>
                <tbody>{(data.topClientes || []).map((c: any, i: number) => (
                  <tr key={i} className="border-b border-slate-800/50 hover:bg-slate-800/30">
                    <td className="px-3 py-2 text-xs text-slate-500">{i + 1}</td>
                    <td className="px-3 py-2 text-sm text-white">{c.nombre}</td>
                    <td className="px-3 py-2 text-xs text-slate-400">{c.num}</td>
                    <td className="px-3 py-2 text-sm font-bold text-green-400">{fmt(c.total)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </TableWrapper>
          )}

          {/* Por vendedor */}
          {data.porVendedor?.length > 0 && (
            <TableWrapper title="Ventas por vendedor" subtitle={data.porVendedor.length + ' vendedores'}>
              <table className="w-full">
                <thead><tr className="border-b border-slate-800">
                  {['Vendedor', 'Facturas', 'Total', '% del total'].map(h =>
                    <th key={h} className="text-left text-slate-400 text-xs font-medium px-3 py-3">{h}</th>
                  )}
                </tr></thead>
                <tbody>{(Array.isArray(data.porVendedor) ? data.porVendedor : []).map((v: any, i: number) => {
                  const pct = data.resumen?.totalFacturado > 0
                    ? ((v.total / data.resumen.totalFacturado) * 100).toFixed(1)
                    : '0.0';
                  return (
                    <tr key={i} className="border-b border-slate-800/50 hover:bg-slate-800/30">
                      <td className="px-3 py-2 text-sm text-white flex items-center gap-2">
                        <Users className="w-3.5 h-3.5 text-slate-500" />{v.nombre}
                      </td>
                      <td className="px-3 py-2 text-xs text-slate-400">{v.num}</td>
                      <td className="px-3 py-2 text-sm font-bold text-green-400">{fmt(v.total)}</td>
                      <td className="px-3 py-2 text-xs text-slate-400">
                        <div className="flex items-center gap-2">
                          <div className="w-20 bg-slate-700 rounded-full h-2">
                            <div className="bg-indigo-500 h-2 rounded-full" style={{ width: pct + '%' }} />
                          </div>
                          {pct}%
                        </div>
                      </td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </TableWrapper>
          )}

          {/* Por familia */}
          {data.porFamilia?.length > 0 && (
            <TableWrapper title="Ventas por familia de articulo" subtitle={data.porFamilia.length + ' familias'}>
              <table className="w-full">
                <thead><tr className="border-b border-slate-800">
                  {['Familia', 'Lineas', 'Cantidad', 'Total'].map(h =>
                    <th key={h} className="text-left text-slate-400 text-xs font-medium px-3 py-3">{h}</th>
                  )}
                </tr></thead>
                <tbody>{(Array.isArray(data.porFamilia) ? data.porFamilia : []).slice(0, 15).map((f: any, i: number) => (
                  <tr key={i} className="border-b border-slate-800/50 hover:bg-slate-800/30">
                    <td className="px-3 py-2 text-sm text-white">{f.nombre}</td>
                    <td className="px-3 py-2 text-xs text-slate-400">{f.num}</td>
                    <td className="px-3 py-2 text-xs text-slate-400">{fmtNum(f.cantidad)}</td>
                    <td className="px-3 py-2 text-sm font-bold text-green-400">{fmt(f.total)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </TableWrapper>
          )}
        </div>
      )}

      {/* ============================================ */}
      {/* TAB: COBROS Y PAGOS */}
      {/* ============================================ */}
      {!loading && tab === 'cobros' && data && (
        <div className="space-y-6">
          <div className="grid grid-cols-4 gap-4">
            <StatCard label="Total cobrado" value={fmt(data.cobrosRealizados?.total)} color="text-green-400" />
            <StatCard label="Total pagado" value={fmt(data.pagosRealizados?.total)} color="text-red-400" />
            <StatCard label="Saldo neto"
              value={fmt((data.cobrosRealizados?.total || 0) - (data.pagosRealizados?.total || 0))}
              color={(data.cobrosRealizados?.total || 0) - (data.pagosRealizados?.total || 0) >= 0 ? 'text-green-400' : 'text-red-400'} />
            <StatCard label="Facturas vencidas"
              value={(data.previsionCobros?.['90+']?.count || 0) + (data.previsionCobros?.['61-90']?.count || 0) +
                (data.previsionCobros?.['31-60']?.count || 0) + (data.previsionCobros?.['0-30']?.count || 0)}
              color="text-orange-400" />
          </div>

          {/* Cobros vs Pagos por mes */}
          <div className="bg-slate-900 rounded-xl border border-slate-800 p-4">
            <h3 className="text-white font-semibold mb-4">Cobros vs Pagos por mes {year}</h3>
            <div className="flex items-end gap-2" style={{ height: 200 }}>
              {Array.from({ length: 12 }, (_, i) => {
                const cobro = data.cobrosRealizados?.porMes?.find((m: any) => m.mes === i + 1)?.total || 0;
                const pago = data.pagosRealizados?.porMes?.find((m: any) => m.mes === i + 1)?.total || 0;
                const allCobros = data.cobrosRealizados?.porMes?.map((m: any) => m.total) || [0];
                const allPagos = data.pagosRealizados?.porMes?.map((m: any) => m.total) || [0];
                const maxVal = Math.max(...allCobros, ...allPagos, 1);
                const pctC = (cobro / maxVal) * 100;
                const pctP = (pago / maxVal) * 100;
                return (
                  <div key={i} className="flex-1 flex flex-col items-center gap-1">
                    <div className="w-full flex items-end gap-0.5" style={{ height: 160 }}>
                      <div className="flex-1 bg-green-600 rounded-t transition-all hover:bg-green-500"
                        style={{ height: pctC + '%', minHeight: cobro > 0 ? 3 : 0 }}
                        title={'Cobrado: ' + fmt(cobro)} />
                      <div className="flex-1 bg-red-600 rounded-t transition-all hover:bg-red-500"
                        style={{ height: pctP + '%', minHeight: pago > 0 ? 3 : 0 }}
                        title={'Pagado: ' + fmt(pago)} />
                    </div>
                    <div className="text-xs text-slate-500">{mesesNombres[i].substring(0, 3)}</div>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center gap-4 mt-3 justify-center">
              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <div className="w-3 h-3 rounded bg-green-600" />Cobros
              </div>
              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <div className="w-3 h-3 rounded bg-red-600" />Pagos
              </div>
            </div>
          </div>

          {/* Aging table cobros */}
          <TableWrapper title="Envejecimiento de cobros pendientes">
            <table className="w-full">
              <thead><tr className="border-b border-slate-800">
                {['Periodo', 'Num. facturas', 'Importe pendiente'].map(h =>
                  <th key={h} className="text-left text-slate-400 text-xs font-medium px-3 py-3">{h}</th>
                )}
              </tr></thead>
              <tbody>
                {[
                  { label: '0 - 30 dias', key: '0-30', color: 'text-green-400' },
                  { label: '31 - 60 dias', key: '31-60', color: 'text-yellow-400' },
                  { label: '61 - 90 dias', key: '61-90', color: 'text-orange-400' },
                  { label: 'Mas de 90 dias', key: '90+', color: 'text-red-400' },
                ].map(row => (
                  <tr key={row.key} className="border-b border-slate-800/50 hover:bg-slate-800/30">
                    <td className="px-3 py-2.5 text-sm text-white">{row.label}</td>
                    <td className="px-3 py-2.5 text-sm text-slate-400">{data.previsionCobros?.[row.key]?.count || 0}</td>
                    <td className={'px-3 py-2.5 text-sm font-bold ' + row.color}>
                      {fmt(data.previsionCobros?.[row.key]?.total || 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrapper>

          {/* Aging table pagos */}
          <TableWrapper title="Envejecimiento de pagos pendientes">
            <table className="w-full">
              <thead><tr className="border-b border-slate-800">
                {['Periodo', 'Num. facturas', 'Importe pendiente'].map(h =>
                  <th key={h} className="text-left text-slate-400 text-xs font-medium px-3 py-3">{h}</th>
                )}
              </tr></thead>
              <tbody>
                {[
                  { label: '0 - 30 dias', key: '0-30', color: 'text-green-400' },
                  { label: '31 - 60 dias', key: '31-60', color: 'text-yellow-400' },
                  { label: '61 - 90 dias', key: '61-90', color: 'text-orange-400' },
                  { label: 'Mas de 90 dias', key: '90+', color: 'text-red-400' },
                ].map(row => (
                  <tr key={row.key} className="border-b border-slate-800/50 hover:bg-slate-800/30">
                    <td className="px-3 py-2.5 text-sm text-white">{row.label}</td>
                    <td className="px-3 py-2.5 text-sm text-slate-400">{data.previsionPagos?.[row.key]?.count || 0}</td>
                    <td className={'px-3 py-2.5 text-sm font-bold ' + row.color}>
                      {fmt(data.previsionPagos?.[row.key]?.total || 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrapper>

          {/* Clientes morosos */}
          {data.clientesMorosos?.length > 0 && (
            <TableWrapper title="Clientes morosos" subtitle={data.clientesMorosos.length + ' clientes con facturas vencidas'}>
              <table className="w-full">
                <thead><tr className="border-b border-slate-800">
                  {['Cliente', 'CIF/NIF', 'Facturas vencidas', 'Importe vencido', 'Max. dias retraso'].map(h =>
                    <th key={h} className="text-left text-slate-400 text-xs font-medium px-3 py-3">{h}</th>
                  )}
                </tr></thead>
                <tbody>{(Array.isArray(data.clientesMorosos) ? data.clientesMorosos : []).map((c: any, i: number) => (
                  <tr key={i} className="border-b border-slate-800/50 hover:bg-slate-800/30">
                    <td className="px-3 py-2 text-sm text-white flex items-center gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 text-red-400" />{c.nombre}
                    </td>
                    <td className="px-3 py-2 text-xs text-slate-400">{c.cifNif || '-'}</td>
                    <td className="px-3 py-2 text-sm text-orange-400">{c.numFacturas}</td>
                    <td className="px-3 py-2 text-sm font-bold text-red-400">{fmt(c.importeVencido)}</td>
                    <td className="px-3 py-2 text-sm text-red-400">{c.diasMaxRetraso} dias</td>
                  </tr>
                ))}</tbody>
              </table>
            </TableWrapper>
          )}
        </div>
      )}

      {/* ============================================ */}
      {/* TAB: STOCK */}
      {/* ============================================ */}
      {!loading && tab === 'stock' && data && (
        <div className="space-y-6">
          <div className="grid grid-cols-3 gap-4">
            <StatCard label="Valoracion total stock" value={fmt(data.valoracionTotal)} color="text-green-400" />
            <StatCard label="Total articulos activos" value={data.totalArticulos || 0} color="text-blue-400" />
            <StatCard label="Articulos bajo minimos" value={data.numBajoMinimos || 0}
              color={data.numBajoMinimos > 0 ? 'text-red-400' : 'text-green-400'} />
          </div>

          {/* Bajo minimos */}
          {data.articulosBajoMinimos?.length > 0 && (
            <TableWrapper title="Articulos bajo minimos"
              subtitle={data.articulosBajoMinimos.length + ' articulos requieren reposicion'}>
              <table className="w-full">
                <thead><tr className="border-b border-slate-800">
                  {['Referencia', 'Articulo', 'Familia', 'Stock actual', 'Stock minimo', 'Deficit'].map(h =>
                    <th key={h} className="text-left text-slate-400 text-xs font-medium px-3 py-3">{h}</th>
                  )}
                </tr></thead>
                <tbody>{(Array.isArray(data.articulosBajoMinimos) ? data.articulosBajoMinimos : []).map((a: any) => {
                  const deficit = (a.stockMinimo || 0) - (a.stockActual || 0);
                  return (
                    <tr key={a.id} className="border-b border-slate-800/50 hover:bg-slate-800/30">
                      <td className="px-3 py-2 text-xs font-mono text-blue-400">{a.referencia}</td>
                      <td className="px-3 py-2 text-sm text-white">{a.nombre}</td>
                      <td className="px-3 py-2 text-xs text-slate-400">{a.familia?.nombre || '-'}</td>
                      <td className="px-3 py-2 text-sm text-red-400 font-bold">{fmtNum(a.stockActual)}</td>
                      <td className="px-3 py-2 text-sm text-slate-400">{fmtNum(a.stockMinimo)}</td>
                      <td className="px-3 py-2 text-sm text-red-400 flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5" />-{fmtNum(deficit)}
                      </td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </TableWrapper>
          )}

          {/* Top vendidos */}
          {data.topArticulosVendidos?.length > 0 && (
            <TableWrapper title="Top 20 articulos mas vendidos" subtitle="Por cantidad total vendida">
              <table className="w-full">
                <thead><tr className="border-b border-slate-800">
                  {['#', 'Referencia', 'Articulo', 'Familia', 'Cant. vendida', 'Total vendido'].map(h =>
                    <th key={h} className="text-left text-slate-400 text-xs font-medium px-3 py-3">{h}</th>
                  )}
                </tr></thead>
                <tbody>{(Array.isArray(data.topArticulosVendidos) ? data.topArticulosVendidos : []).map((a: any, i: number) => (
                  <tr key={i} className="border-b border-slate-800/50 hover:bg-slate-800/30">
                    <td className="px-3 py-2 text-xs text-slate-500">{i + 1}</td>
                    <td className="px-3 py-2 text-xs font-mono text-blue-400">{a.referencia}</td>
                    <td className="px-3 py-2 text-sm text-white">{a.nombre}</td>
                    <td className="px-3 py-2 text-xs text-slate-400">{a.familia}</td>
                    <td className="px-3 py-2 text-sm text-white font-bold">{fmtNum(a.cantidadVendida)}</td>
                    <td className="px-3 py-2 text-sm font-bold text-green-400">{fmt(a.totalVendido)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </TableWrapper>
          )}
        </div>
      )}

      {/* ============================================ */}
      {/* TAB: IVA TRIMESTRAL */}
      {/* ============================================ */}
      {!loading && tab === 'iva' && data && (
        <div className="space-y-6">
          {/* Resumen cards */}
          <div className="grid grid-cols-4 gap-4">
            <StatCard label="IVA repercutido" value={fmt(data.resumen?.totalIva)} color="text-blue-400" />
            <StatCard label="IVA soportado" value={fmt(data.resumen?.totalIvaRecibidas)} color="text-orange-400" />
            <StatCard label="Liquidacion IVA" value={fmt(data.resumen?.liquidacion)}
              color={(data.resumen?.liquidacion || 0) >= 0 ? 'text-red-400' : 'text-green-400'} />
            <StatCard label="IRPF retenido" value={fmt(data.resumen?.totalIrpf)} color="text-yellow-400" />
          </div>

          {/* Desglose por tipo IVA */}
          {(data.resumen?.desglosePorIva?.length > 0 || data.resumen?.desgloseRecibidas?.length > 0) && (
            <div className="grid grid-cols-2 gap-4">
              {/* Emitidas desglose */}
              <div className="bg-slate-900 rounded-xl border border-slate-800 p-4">
                <h3 className="text-white font-semibold mb-3 text-sm">Desglose IVA repercutido</h3>
                <div className="space-y-2">
                  {(data.resumen?.desglosePorIva || []).map((d: any) => (
                    <div key={d.tipoIva} className="flex items-center justify-between bg-slate-800 rounded-lg px-3 py-2">
                      <span className="text-sm text-white">IVA {d.tipoIva}%</span>
                      <div className="text-right">
                        <div className="text-xs text-slate-400">Base: {fmt(d.base)}</div>
                        <div className="text-sm font-bold text-blue-400">{fmt(d.iva)}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              {/* Recibidas desglose */}
              <div className="bg-slate-900 rounded-xl border border-slate-800 p-4">
                <h3 className="text-white font-semibold mb-3 text-sm">Desglose IVA soportado</h3>
                <div className="space-y-2">
                  {(data.resumen?.desgloseRecibidas || []).map((d: any) => (
                    <div key={d.tipoIva} className="flex items-center justify-between bg-slate-800 rounded-lg px-3 py-2">
                      <span className="text-sm text-white">IVA {d.tipoIva}%</span>
                      <div className="text-right">
                        <div className="text-xs text-slate-400">Base: {fmt(d.base)}</div>
                        <div className="text-sm font-bold text-orange-400">{fmt(d.iva)}</div>
                      </div>
                    </div>
                  ))}
                  {(!data.resumen?.desgloseRecibidas || data.resumen.desgloseRecibidas.length === 0) && (
                    <div className="text-slate-500 text-sm text-center py-4">Sin facturas recibidas en este periodo</div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Resumen general */}
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-slate-900 rounded-xl border border-slate-800 p-4">
              <h4 className="text-slate-400 text-xs mb-2">Facturas emitidas</h4>
              <div className="space-y-1">
                <div className="flex justify-between"><span className="text-sm text-slate-400">Base imponible:</span><span className="text-sm text-white font-bold">{fmt(data.resumen?.totalBase)}</span></div>
                <div className="flex justify-between"><span className="text-sm text-slate-400">IVA repercutido:</span><span className="text-sm text-blue-400 font-bold">{fmt(data.resumen?.totalIva)}</span></div>
                <div className="flex justify-between"><span className="text-sm text-slate-400">IRPF:</span><span className="text-sm text-orange-400 font-bold">{fmt(data.resumen?.totalIrpf)}</span></div>
                <div className="flex justify-between border-t border-slate-700 pt-1"><span className="text-sm text-slate-400">Total:</span><span className="text-sm text-green-400 font-bold">{fmt(data.resumen?.totalFacturado)}</span></div>
                <div className="text-xs text-slate-500 mt-1">{data.resumen?.numFacturas} facturas</div>
              </div>
            </div>
            <div className="bg-slate-900 rounded-xl border border-slate-800 p-4">
              <h4 className="text-slate-400 text-xs mb-2">Facturas recibidas</h4>
              <div className="space-y-1">
                <div className="flex justify-between"><span className="text-sm text-slate-400">Base imponible:</span><span className="text-sm text-white font-bold">{fmt(data.resumen?.totalBaseRecibidas)}</span></div>
                <div className="flex justify-between"><span className="text-sm text-slate-400">IVA soportado:</span><span className="text-sm text-orange-400 font-bold">{fmt(data.resumen?.totalIvaRecibidas)}</span></div>
                <div className="flex justify-between border-t border-slate-700 pt-1"><span className="text-sm text-slate-400">Total:</span><span className="text-sm text-green-400 font-bold">{fmt(data.resumen?.totalRecibidas)}</span></div>
                <div className="text-xs text-slate-500 mt-1">{data.resumen?.numFacturasRecibidas} facturas</div>
              </div>
            </div>
          </div>

          {/* Facturas emitidas table */}
          <TableWrapper title={'Facturas emitidas T' + trimestre + ' ' + year}
            subtitle={data.resumen?.numFacturas + ' facturas'}>
            <table className="w-full">
              <thead><tr className="border-b border-slate-800">
                {['Numero', 'Fecha', 'Cliente', 'CIF/NIF', 'Base', 'IVA', 'IRPF', 'Total'].map(h =>
                  <th key={h} className="text-left text-slate-400 text-xs font-medium px-3 py-3">{h}</th>
                )}
              </tr></thead>
              <tbody>
                {(data.facturas || []).map((f: any) => (
                  <tr key={f.id} className="border-b border-slate-800/50 hover:bg-slate-800/30">
                    <td className="px-3 py-2 text-xs font-mono text-blue-400">{f.numeroCompleto}</td>
                    <td className="px-3 py-2 text-xs text-slate-400">{fmtDate(f.fechaEmision)}</td>
                    <td className="px-3 py-2 text-xs text-white">{f.cliente || '-'}</td>
                    <td className="px-3 py-2 text-xs text-slate-400">{f.cifNif || '-'}</td>
                    <td className="px-3 py-2 text-xs text-right text-slate-300">{fmt(f.baseImponible)}</td>
                    <td className="px-3 py-2 text-xs text-right text-blue-400">{fmt(f.totalIva)}</td>
                    <td className="px-3 py-2 text-xs text-right text-orange-400">{fmt(f.totalIrpf)}</td>
                    <td className="px-3 py-2 text-xs text-right font-bold text-white">{fmt(f.total)}</td>
                  </tr>
                ))}
                {(data.facturas || []).length > 0 && (
                  <tr className="border-t-2 border-slate-600 bg-slate-800/50">
                    <td colSpan={4} className="px-3 py-2 text-xs font-bold text-white">TOTALES</td>
                    <td className="px-3 py-2 text-xs text-right font-bold text-white">{fmt(data.resumen?.totalBase)}</td>
                    <td className="px-3 py-2 text-xs text-right font-bold text-blue-400">{fmt(data.resumen?.totalIva)}</td>
                    <td className="px-3 py-2 text-xs text-right font-bold text-orange-400">{fmt(data.resumen?.totalIrpf)}</td>
                    <td className="px-3 py-2 text-xs text-right font-bold text-green-400">{fmt(data.resumen?.totalFacturado)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </TableWrapper>

          {/* Facturas recibidas table */}
          <TableWrapper title={'Facturas recibidas T' + trimestre + ' ' + year}
            subtitle={data.resumen?.numFacturasRecibidas + ' facturas'}>
            <table className="w-full">
              <thead><tr className="border-b border-slate-800">
                {['Numero', 'Fecha', 'Proveedor', 'CIF/NIF', 'Base', 'IVA', 'Total'].map(h =>
                  <th key={h} className="text-left text-slate-400 text-xs font-medium px-3 py-3">{h}</th>
                )}
              </tr></thead>
              <tbody>
                {(data.libroRecibidas || []).length === 0 && (
                  <tr><td colSpan={7} className="px-3 py-8 text-center text-slate-500 text-sm">
                    Sin facturas recibidas en este periodo
                  </td></tr>
                )}
                {(data.libroRecibidas || []).map((f: any) => (
                  <tr key={f.id} className="border-b border-slate-800/50 hover:bg-slate-800/30">
                    <td className="px-3 py-2 text-xs font-mono text-blue-400">{f.numero}</td>
                    <td className="px-3 py-2 text-xs text-slate-400">{fmtDate(f.fechaEmision)}</td>
                    <td className="px-3 py-2 text-xs text-white">{f.proveedor}</td>
                    <td className="px-3 py-2 text-xs text-slate-400">{f.cifNif || '-'}</td>
                    <td className="px-3 py-2 text-xs text-right text-slate-300">{fmt(f.baseImponible)}</td>
                    <td className="px-3 py-2 text-xs text-right text-orange-400">{fmt(f.totalIva)}</td>
                    <td className="px-3 py-2 text-xs text-right font-bold text-white">{fmt(f.total)}</td>
                  </tr>
                ))}
                {(data.libroRecibidas || []).length > 0 && (
                  <tr className="border-t-2 border-slate-600 bg-slate-800/50">
                    <td colSpan={4} className="px-3 py-2 text-xs font-bold text-white">TOTALES</td>
                    <td className="px-3 py-2 text-xs text-right font-bold text-white">{fmt(data.resumen?.totalBaseRecibidas)}</td>
                    <td className="px-3 py-2 text-xs text-right font-bold text-orange-400">{fmt(data.resumen?.totalIvaRecibidas)}</td>
                    <td className="px-3 py-2 text-xs text-right font-bold text-green-400">{fmt(data.resumen?.totalRecibidas)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </TableWrapper>
        </div>
      )}

      {/* ============================================ */}
      {/* TAB: MODELO 303 */}
      {/* ============================================ */}
      {!loading && tab === 'modelo303' && data && (() => {
        const d = data.devengado || {};
        const ded = data.deducible || {};
        const res = data.resultado || {};
        const casillas: any[] = data.casillas || [];
        const getCasilla = (num: number) => casillas.find((c: any) => c.num === num)?.value || 0;

        const imprimirModelo303 = () => {
          const casillasRows = casillas.map((c: any) =>
            '<tr><td style="padding:4px 8px;border-bottom:1px solid #eee;color:#666;font-size:12px">[' + c.num + ']</td>' +
            '<td style="padding:4px 8px;border-bottom:1px solid #eee;font-size:12px">' + c.label + '</td>' +
            '<td style="padding:4px 8px;border-bottom:1px solid #eee;text-align:right;font-weight:bold;font-size:12px">' + fmt(c.value) + '</td></tr>'
          ).join('');
          const html = '<html><head><meta charset="UTF-8"><title>Modelo 303</title>' +
            '<style>body{font-family:Arial;padding:30px;font-size:13px;max-width:800px;margin:0 auto}' +
            'h1{font-size:20px;color:#1e40af;border-bottom:3px solid #1e40af;padding-bottom:8px}' +
            'h2{font-size:14px;color:#333;margin-top:24px;margin-bottom:8px;background:#f3f4f6;padding:6px 12px;border-radius:4px}' +
            'table{width:100%;border-collapse:collapse;margin-bottom:16px}' +
            '.header{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:20px}' +
            '.resultado{font-size:20px;font-weight:bold;padding:16px;text-align:center;border-radius:8px;margin-top:20px}' +
            '.positivo{background:#fef2f2;color:#dc2626;border:2px solid #dc2626}' +
            '.negativo{background:#f0fdf4;color:#16a34a;border:2px solid #16a34a}' +
            '</style></head><body>' +
            '<h1>Modelo 303 - Autoliquidacion IVA</h1>' +
            '<div class="header"><div><strong>Sujeto pasivo:</strong> ' + (data.empresa?.nombre || '') + '<br>' +
            '<strong>NIF:</strong> ' + (data.empresa?.cif || '') + '</div>' +
            '<div style="text-align:right"><strong>Periodo:</strong> ' + data.periodo + '<br>' +
            '<strong>Facturas emitidas:</strong> ' + data.numFacturasEmitidas + '<br>' +
            '<strong>Facturas recibidas:</strong> ' + data.numFacturasRecibidas + '</div></div>' +
            '<h2>IVA devengado</h2>' +
            '<table>' + casillas.filter((c: any) => c.num <= 27).map((c: any) =>
              '<tr><td style="padding:4px 8px;border-bottom:1px solid #eee;color:#666;width:40px;font-size:12px">[' + c.num + ']</td>' +
              '<td style="padding:4px 8px;border-bottom:1px solid #eee;font-size:12px">' + c.label + '</td>' +
              '<td style="padding:4px 8px;border-bottom:1px solid #eee;text-align:right;font-weight:bold;font-size:12px">' + fmt(c.value) + '</td></tr>'
            ).join('') + '</table>' +
            '<h2>IVA deducible</h2>' +
            '<table>' + casillas.filter((c: any) => c.num >= 28 && c.num <= 45).map((c: any) =>
              '<tr><td style="padding:4px 8px;border-bottom:1px solid #eee;color:#666;width:40px;font-size:12px">[' + c.num + ']</td>' +
              '<td style="padding:4px 8px;border-bottom:1px solid #eee;font-size:12px">' + c.label + '</td>' +
              '<td style="padding:4px 8px;border-bottom:1px solid #eee;text-align:right;font-weight:bold;font-size:12px">' + fmt(c.value) + '</td></tr>'
            ).join('') + '</table>' +
            '<h2>Resultado</h2>' +
            '<table>' + casillas.filter((c: any) => c.num >= 46).map((c: any) =>
              '<tr><td style="padding:4px 8px;border-bottom:1px solid #eee;color:#666;width:40px;font-size:12px">[' + c.num + ']</td>' +
              '<td style="padding:4px 8px;border-bottom:1px solid #eee;font-size:12px">' + c.label + '</td>' +
              '<td style="padding:4px 8px;border-bottom:1px solid #eee;text-align:right;font-weight:bold;font-size:12px">' + fmt(c.value) + '</td></tr>'
            ).join('') + '</table>' +
            '<div class="resultado ' + (res.aIngresarDevolver >= 0 ? 'positivo' : 'negativo') + '">' +
            'RESULTADO: ' + fmt(res.aIngresarDevolver) + ' (' + (res.aIngresarDevolver >= 0 ? 'A INGRESAR' : 'A DEVOLVER') + ')</div>' +
            '</body></html>';
          const w = window.open('', '_blank', 'width=900,height=700');
          if (w) { w.document.write(html); w.document.close(); setTimeout(() => w.print(), 500); }
        };

        return (
          <div className="space-y-6">
            {/* Header info */}
            <div className="bg-slate-900 rounded-xl border border-slate-800 p-4 flex items-center justify-between">
              <div>
                <h3 className="text-white font-semibold">Modelo 303 - Autoliquidacion IVA</h3>
                <p className="text-slate-400 text-sm">
                  {data.empresa?.nombre} &middot; NIF: {data.empresa?.cif} &middot; Periodo: {data.periodo}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500">
                  {data.numFacturasEmitidas} emitidas / {data.numFacturasRecibidas} recibidas
                </span>
                <button onClick={imprimirModelo303}
                  className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-1.5 rounded-lg text-sm font-medium">
                  <Printer className="w-4 h-4" />Imprimir
                </button>
              </div>
            </div>

            {/* Result card */}
            <div className={'rounded-xl border-2 p-6 text-center ' +
              (res.aIngresarDevolver >= 0
                ? 'border-red-500/50 bg-red-950/20'
                : 'border-green-500/50 bg-green-950/20')}>
              <div className="text-slate-400 text-sm mb-1">Resultado liquidacion [71]</div>
              <div className={'text-3xl font-bold ' + (res.aIngresarDevolver >= 0 ? 'text-red-400' : 'text-green-400')}>
                {fmt(res.aIngresarDevolver)}
              </div>
              <div className={'text-sm mt-1 ' + (res.aIngresarDevolver >= 0 ? 'text-red-400' : 'text-green-400')}>
                {res.aIngresarDevolver >= 0 ? 'A INGRESAR' : 'A DEVOLVER'}
              </div>
            </div>

            {/* Summary KPIs */}
            <div className="grid grid-cols-4 gap-4">
              <StatCard label="Total cuotas devengadas [27]" value={fmt(d.totalCuotasDevengadas)} color="text-blue-400" />
              <StatCard label="Total a deducir [45]" value={fmt(ded.totalDeducir)} color="text-orange-400" />
              <StatCard label="Diferencia [46]" value={fmt(res.diferencia)} color="text-white" />
              <StatCard label="Compensar ant. [65]" value={fmt(res.compensar)} color="text-purple-400" />
            </div>

            {/* IVA Devengado */}
            <TableWrapper title="IVA Devengado" subtitle="Regimen general">
              <table className="w-full">
                <thead><tr className="border-b border-slate-800">
                  {['Casilla', 'Concepto', 'Base imponible', 'Tipo %', 'Cuota'].map(h =>
                    <th key={h} className="text-left text-slate-400 text-xs font-medium px-3 py-3">{h}</th>
                  )}
                </tr></thead>
                <tbody>
                  {[
                    { label: 'Regimen general 21%', base: d.regimen21?.base, tipo: 21, cuota: d.regimen21?.cuota, cas: [1, 2, 3] },
                    { label: 'Regimen general 10%', base: d.regimen10?.base, tipo: 10, cuota: d.regimen10?.cuota, cas: [4, 5, 6] },
                    { label: 'Regimen general 4%', base: d.regimen4?.base, tipo: 4, cuota: d.regimen4?.cuota, cas: [7, 8, 9] },
                    { label: 'Recargo equivalencia', base: d.recargoEquiv?.base, tipo: d.recargoEquiv?.tipo, cuota: d.recargoEquiv?.cuota, cas: [10, 11, 12] },
                  ].map((row, i) => (
                    <tr key={i} className="border-b border-slate-800/50 hover:bg-slate-800/30">
                      <td className="px-3 py-2 text-xs text-slate-500 font-mono">[{row.cas.join(',')}]</td>
                      <td className="px-3 py-2 text-sm text-white">{row.label}</td>
                      <td className="px-3 py-2 text-sm text-right text-slate-300">{fmt(row.base)}</td>
                      <td className="px-3 py-2 text-sm text-center text-slate-400">{row.tipo}%</td>
                      <td className="px-3 py-2 text-sm text-right font-bold text-blue-400">{fmt(row.cuota)}</td>
                    </tr>
                  ))}
                  <tr className="border-t-2 border-slate-600 bg-slate-800/50">
                    <td className="px-3 py-2 text-xs text-slate-500 font-mono">[27]</td>
                    <td colSpan={3} className="px-3 py-2 text-sm font-bold text-white">Total cuotas devengadas</td>
                    <td className="px-3 py-2 text-sm text-right font-bold text-blue-400">{fmt(d.totalCuotasDevengadas)}</td>
                  </tr>
                </tbody>
              </table>
            </TableWrapper>

            {/* IVA Deducible */}
            <TableWrapper title="IVA Deducible">
              <table className="w-full">
                <thead><tr className="border-b border-slate-800">
                  {['Casilla', 'Concepto', 'Base imponible', 'Cuota'].map(h =>
                    <th key={h} className="text-left text-slate-400 text-xs font-medium px-3 py-3">{h}</th>
                  )}
                </tr></thead>
                <tbody>
                  {[
                    { label: 'Op. interiores corrientes', base: ded.opInteriores?.base, cuota: ded.opInteriores?.cuota, cas: [28, 29] },
                    { label: 'Bienes de inversion', base: ded.bienesInversion?.base, cuota: ded.bienesInversion?.cuota, cas: [30, 31] },
                    { label: 'Importaciones', base: ded.importaciones?.base, cuota: ded.importaciones?.cuota, cas: [34, 35] },
                  ].map((row, i) => (
                    <tr key={i} className="border-b border-slate-800/50 hover:bg-slate-800/30">
                      <td className="px-3 py-2 text-xs text-slate-500 font-mono">[{row.cas.join(',')}]</td>
                      <td className="px-3 py-2 text-sm text-white">{row.label}</td>
                      <td className="px-3 py-2 text-sm text-right text-slate-300">{fmt(row.base)}</td>
                      <td className="px-3 py-2 text-sm text-right font-bold text-orange-400">{fmt(row.cuota)}</td>
                    </tr>
                  ))}
                  <tr className="border-t-2 border-slate-600 bg-slate-800/50">
                    <td className="px-3 py-2 text-xs text-slate-500 font-mono">[45]</td>
                    <td colSpan={2} className="px-3 py-2 text-sm font-bold text-white">Total a deducir</td>
                    <td className="px-3 py-2 text-sm text-right font-bold text-orange-400">{fmt(ded.totalDeducir)}</td>
                  </tr>
                </tbody>
              </table>
            </TableWrapper>

            {/* Resultado */}
            <TableWrapper title="Resultado de la liquidacion">
              <table className="w-full">
                <thead><tr className="border-b border-slate-800">
                  {['Casilla', 'Concepto', 'Importe'].map(h =>
                    <th key={h} className="text-left text-slate-400 text-xs font-medium px-3 py-3">{h}</th>
                  )}
                </tr></thead>
                <tbody>
                  {[
                    { num: 46, label: 'Diferencia (cuotas devengadas - deducciones)', value: res.diferencia },
                    { num: 64, label: 'Resultado liquidacion', value: res.resultadoLiquidacion },
                    { num: 65, label: 'A compensar periodos anteriores', value: res.compensar },
                    { num: 69, label: 'Resultado', value: res.resultado },
                  ].map((row, i) => (
                    <tr key={i} className="border-b border-slate-800/50 hover:bg-slate-800/30">
                      <td className="px-3 py-2 text-xs text-slate-500 font-mono">[{row.num}]</td>
                      <td className="px-3 py-2 text-sm text-white">{row.label}</td>
                      <td className="px-3 py-2 text-sm text-right font-bold text-white">{fmt(row.value)}</td>
                    </tr>
                  ))}
                  <tr className="border-t-2 border-slate-600 bg-slate-800/50">
                    <td className="px-3 py-2 text-xs text-slate-500 font-mono">[71]</td>
                    <td className="px-3 py-2 text-sm font-bold text-white">Resultado a ingresar / devolver</td>
                    <td className={'px-3 py-2 text-lg text-right font-bold ' +
                      (res.aIngresarDevolver >= 0 ? 'text-red-400' : 'text-green-400')}>
                      {fmt(res.aIngresarDevolver)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </TableWrapper>

            {/* All casillas */}
            <TableWrapper title="Todas las casillas" subtitle={casillas.length + ' casillas'}>
              <table className="w-full">
                <thead><tr className="border-b border-slate-800">
                  {['Casilla', 'Descripcion', 'Valor'].map(h =>
                    <th key={h} className="text-left text-slate-400 text-xs font-medium px-3 py-3">{h}</th>
                  )}
                </tr></thead>
                <tbody>
                  {casillas.map((c: any, i: number) => (
                    <tr key={i} className={'border-b border-slate-800/50 hover:bg-slate-800/30' +
                      ([27, 45, 46, 69, 71].includes(c.num) ? ' bg-slate-800/40' : '')}>
                      <td className="px-3 py-2 text-xs font-mono text-indigo-400 font-bold">[{c.num}]</td>
                      <td className="px-3 py-2 text-sm text-white">{c.label}</td>
                      <td className={'px-3 py-2 text-sm text-right font-bold ' +
                        ([27, 45, 46, 69, 71].includes(c.num) ? 'text-indigo-400' : 'text-slate-300')}>
                        {c.num === 2 || c.num === 5 || c.num === 8 || c.num === 11 ? c.value + '%' : fmt(c.value)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrapper>
          </div>
        );
      })()}

      {/* ============================================ */}
      {/* TAB: VENCIMIENTOS */}
      {/* ============================================ */}
      {!loading && tab === 'vencimientos' && data && (() => {
        const vencimientos: any[] = Array.isArray(data.data) ? data.data : Array.isArray(data.vencimientos) ? data.vencimientos : Array.isArray(data) ? data : [];
        const totales = data.totales || vencimientos.reduce((acc: any, v: any) => {
          const est = v.estado || '';
          if (est === 'PENDIENTE' || est === 'VENCIDO') acc.pendiente += (v.importe || 0);
          if (est === 'VENCIDO') acc.vencido += (v.importe || 0);
          if (est === 'PAGADO' || est === 'PAGADO_PARCIAL') acc.pagado += (v.importePagado || v.importe || 0);
          return acc;
        }, { pendiente: 0, vencido: 0, pagado: 0 });
        const estadoBadge = (estado: string) => {
          const colors: Record<string, string> = {
            PENDIENTE: 'bg-slate-600 text-slate-200',
            VENCIDO: 'bg-red-600 text-red-100',
            PAGADO: 'bg-green-600 text-green-100',
            PAGADO_PARCIAL: 'bg-orange-600 text-orange-100',
          };
          return colors[estado] || 'bg-slate-600 text-slate-200';
        };
        const exportarVencimientosCSV = () => {
          const rows = [['Factura', 'Cliente', 'Importe', 'Fecha vto', 'Estado', 'Días vencido'].join(';')];
          vencimientos.forEach((v: any) => {
            rows.push([
              v.factura || '', v.cliente || '', (v.importe || 0).toString().replace('.', ','),
              fmtDate(v.fechaVencimiento), v.estado || '', (v.diasVencido || 0).toString()
            ].join(';'));
          });
          downloadCSV(rows.join('\n'), 'vencimientos_' + vDesde + '_' + vHasta + '.csv');
        };
        return (
          <div className="space-y-6">
            <div className="grid grid-cols-3 gap-4">
              <StatCard label="Total pendiente" value={fmt(totales.pendiente)} color="text-orange-400" />
              <StatCard label="Total vencido" value={fmt(totales.vencido)} color="text-red-400" />
              <StatCard label="Total pagado" value={fmt(totales.pagado)} color="text-green-400" />
            </div>

            <div className="flex justify-end">
              <button onClick={exportarVencimientosCSV}
                className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-1.5 rounded-lg text-sm font-medium">
                <Download className="w-4 h-4" />Exportar CSV
              </button>
            </div>

            <TableWrapper title="Vencimientos" subtitle={vencimientos.length + ' registros'}>
              <table className="w-full">
                <thead><tr className="border-b border-slate-800">
                  {['Factura', 'Cliente', 'Importe', 'Fecha vto', 'Estado', 'Días vencido'].map(h =>
                    <th key={h} className="text-left text-slate-400 text-xs font-medium px-3 py-3">{h}</th>
                  )}
                </tr></thead>
                <tbody>
                  {vencimientos.length === 0 && (
                    <tr><td colSpan={6} className="px-3 py-8 text-center text-slate-500 text-sm">
                      Sin vencimientos en el periodo seleccionado
                    </td></tr>
                  )}
                  {vencimientos.map((v: any, i: number) => (
                    <tr key={i} className="border-b border-slate-800/50 hover:bg-slate-800/30">
                      <td className="px-3 py-2 text-xs font-mono text-blue-400">{v.factura?.numeroCompleto ?? '-'}</td>
                      <td className="px-3 py-2 text-sm text-white">{v.factura?.cliente?.nombre ?? '-'}</td>
                      <td className="px-3 py-2 text-sm text-right font-bold text-white">{fmt(v.importe)}</td>
                      <td className="px-3 py-2 text-xs text-slate-400">{fmtDate(v.fechaVencimiento)}</td>
                      <td className="px-3 py-2">
                        <span className={'inline-block px-2 py-0.5 rounded-full text-xs font-medium ' + estadoBadge(v.estado)}>
                          {(v.estado || '').replace('_', ' ')}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-sm text-slate-400">{v.diasVencido > 0 ? v.diasVencido : '-'}</td>
                    </tr>
                  ))}
                  {vencimientos.length > 0 && (
                    <tr className="border-t-2 border-slate-600 bg-slate-800/50">
                      <td colSpan={2} className="px-3 py-2 text-xs font-bold text-white">TOTALES</td>
                      <td className="px-3 py-2 text-xs text-right font-bold text-white">
                        Pendiente: {fmt(totales.pendiente)}
                      </td>
                      <td className="px-3 py-2 text-xs font-bold text-red-400">
                        Vencido: {fmt(totales.vencido)}
                      </td>
                      <td colSpan={2} className="px-3 py-2 text-xs font-bold text-green-400">
                        Pagado: {fmt(totales.pagado)}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </TableWrapper>
          </div>
        );
      })()}

      {/* ============================================ */}
      {/* TAB: CARTERA COBROS */}
      {/* ============================================ */}
      {!loading && tab === 'cartera' && data && (() => {
        const clientes: any[] = Array.isArray(data.clientes) ? data.clientes : [];
        const totalGeneral = data.totalGeneral || clientes.reduce((sum: number, c: any) => sum + (c.subtotal || c.totalPendiente || 0), 0);
        const colorDias = (dias: number) => {
          if (dias < 15) return 'text-green-400';
          if (dias <= 30) return 'text-yellow-400';
          return 'text-red-400';
        };
        const bgDias = (dias: number) => {
          if (dias < 15) return 'bg-green-900/30';
          if (dias <= 30) return 'bg-yellow-900/30';
          return 'bg-red-900/30';
        };
        return (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4">
              <StatCard label="Total pendiente de cobro" value={fmt(totalGeneral)} color="text-orange-400" />
              <StatCard label="Clientes con deuda" value={clientes.length} color="text-blue-400" />
            </div>

            {clientes.map((cliente: any, ci: number) => (
              <div key={ci} className="bg-slate-900 rounded-xl border border-slate-800 overflow-hidden">
                <div className="p-4 border-b border-slate-800 flex items-center justify-between bg-slate-800/50">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-indigo-400" />
                    <h3 className="text-white font-semibold">{cliente.nombre}</h3>
                  </div>
                  <span className="text-sm font-bold text-orange-400">Pendiente: {fmt(cliente.subtotal || cliente.totalPendiente || 0)}</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead><tr className="border-b border-slate-800">
                      {['Factura', 'Fecha', 'Total', 'Pagado', 'Pendiente', 'Días vencido'].map(h =>
                        <th key={h} className="text-left text-slate-400 text-xs font-medium px-3 py-2">{h}</th>
                      )}
                    </tr></thead>
                    <tbody>
                      {(cliente.facturas || []).map((f: any, fi: number) => (
                        <tr key={fi} className={'border-b border-slate-800/50 hover:bg-slate-800/30 ' + bgDias(f.diasVencido || 0)}>
                          <td className="px-3 py-2 text-xs font-mono text-blue-400 pl-6">{f.numeroCompleto ?? '-'}</td>
                          <td className="px-3 py-2 text-xs text-slate-400">{fmtDate(f.fecha)}</td>
                          <td className="px-3 py-2 text-sm text-white">{fmt(f.total)}</td>
                          <td className="px-3 py-2 text-sm text-green-400">{fmt(f.pagado)}</td>
                          <td className="px-3 py-2 text-sm font-bold text-orange-400">{fmt(f.pendiente)}</td>
                          <td className={'px-3 py-2 text-sm font-bold ' + colorDias(f.diasVencido || 0)}>
                            {f.diasVencido > 0 ? f.diasVencido + ' días' : '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}

            {clientes.length > 0 && (
              <div className="bg-slate-900 rounded-xl border border-slate-800 p-4 flex items-center justify-between">
                <span className="text-white font-bold text-sm">TOTAL GENERAL</span>
                <span className="text-lg font-bold text-orange-400">{fmt(totalGeneral)}</span>
              </div>
            )}

            {clientes.length === 0 && (
              <div className="p-12 text-center text-slate-500">
                <Wallet className="w-12 h-12 mx-auto mb-3 opacity-30" />
                <p>No hay datos de cartera de cobros disponibles.</p>
              </div>
            )}
          </div>
        );
      })()}

      {/* ============ LIBROS OFICIALES ============ */}
      {tab === 'libros' && data && (() => {
        const emitidas = data.emitidas;
        const recibidas = data.recibidas;

        const imprimirLibro = (tipo: 'emitidas' | 'recibidas') => {
          const libro = tipo === 'emitidas' ? emitidas : recibidas;
          if (!libro) return;
          const titulo = tipo === 'emitidas' ? 'Libro registro de facturas expedidas' : 'Libro registro de facturas recibidas';
          const tercero = tipo === 'emitidas' ? 'Destinatario' : 'Proveedor';
          const rows = libro.facturas.map((f: any) =>
            '<tr>' +
            '<td>' + (f.numero || '') + '</td>' +
            '<td>' + fmtDate(f.fecha) + '</td>' +
            '<td>' + (tipo === 'emitidas' ? (f.cifCliente || '') : (f.cifProveedor || '')) + '</td>' +
            '<td>' + (tipo === 'emitidas' ? (f.cliente || '') : (f.proveedor || '')) + '</td>' +
            '<td style="max-width:200px;overflow:hidden;text-overflow:ellipsis">' + (f.descripcion || '') + '</td>' +
            '<td style="text-align:right">' + fmt(f.baseImponible) + '</td>' +
            '<td style="text-align:center">' + f.tipoIva + '%</td>' +
            '<td style="text-align:right">' + fmt(f.cuotaIva) + '</td>' +
            (tipo === 'emitidas' ? '<td style="text-align:right">' + fmt(f.retencionIRPF) + '</td>' : '') +
            '<td style="text-align:right">' + fmt(f.totalFactura) + '</td>' +
            '<td style="text-align:center">' + (f.claveOperacion || '01') + '</td>' +
            '</tr>'
          ).join('');
          const html = '<html><head><meta charset="UTF-8"><title>' + titulo + '</title>' +
            '<style>body{font-family:Arial;padding:20px;font-size:11px}table{width:100%;border-collapse:collapse}' +
            'th{background:#f3f4f6;padding:6px;text-align:left;border-bottom:2px solid #ccc;font-size:10px}' +
            'td{padding:4px 6px;border-bottom:1px solid #eee;font-size:10px}h1{font-size:16px}h2{font-size:12px;color:#666}' +
            '.totales{margin-top:16px;background:#f9fafb;padding:12px;border-radius:6px;font-size:12px}' +
            '.totales td{padding:4px 8px;border:none}</style></head><body>' +
            '<h1>' + titulo + '</h1>' +
            '<h2>' + (libro.empresa?.nombre || '') + ' - CIF: ' + (libro.empresa?.cif || '') + '</h2>' +
            '<h2>Periodo: ' + (libro.periodo?.desde || '') + ' a ' + (libro.periodo?.hasta || '') + '</h2>' +
            '<table><thead><tr><th>N Factura</th><th>Fecha</th><th>NIF ' + tercero + '</th><th>Nombre</th><th>Descripcion</th>' +
            '<th>Base imp.</th><th>Tipo%</th><th>Cuota IVA</th>' +
            (tipo === 'emitidas' ? '<th>IRPF</th>' : '') +
            '<th>Total</th><th>Clave</th></tr></thead><tbody>' + rows + '</tbody></table>' +
            '<div class="totales"><table>' +
            '<tr><td><b>Total facturas:</b></td><td>' + libro.totales.numFacturas + '</td>' +
            '<td><b>Base:</b></td><td>' + fmt(libro.totales.totalBase) + '</td>' +
            '<td><b>IVA:</b></td><td>' + fmt(libro.totales.totalIva) + '</td>' +
            '<td><b>Total:</b></td><td>' + fmt(libro.totales.totalFacturado) + '</td></tr>' +
            '</table></div></body></html>';
          const w = window.open('', '_blank', 'width=1100,height=700');
          if (w) { w.document.write(html); w.document.close(); setTimeout(() => w.print(), 500); }
        };

        const exportarLibroCSV = (tipo: 'emitidas' | 'recibidas') => {
          const libro = tipo === 'emitidas' ? emitidas : recibidas;
          if (!libro) return;
          const sep = ';';
          const titulo = tipo === 'emitidas' ? 'LIBRO FACTURAS EMITIDAS' : 'LIBRO FACTURAS RECIBIDAS';
          const tercero = tipo === 'emitidas' ? 'NIF Destinatario' : 'NIF Proveedor';
          const nombre = tipo === 'emitidas' ? 'Destinatario' : 'Proveedor';
          let csv = titulo + ' - ' + year + ' T' + trimestre + '\n';
          csv += ['N Factura','Fecha',tercero,nombre,'Descripcion','Base imponible','Tipo IVA','Cuota IVA',
            ...(tipo === 'emitidas' ? ['IRPF'] : []),'Total','Clave op.'].join(sep) + '\n';
          libro.facturas.forEach((f: any) => {
            csv += [
              f.numero, fmtDate(f.fecha),
              tipo === 'emitidas' ? f.cifCliente : f.cifProveedor,
              (tipo === 'emitidas' ? f.cliente : f.proveedor).replace(/;/g, ','),
              (f.descripcion || '').replace(/;/g, ','),
              (f.baseImponible || 0).toFixed(2).replace('.', ','),
              f.tipoIva + '%',
              (f.cuotaIva || 0).toFixed(2).replace('.', ','),
              ...(tipo === 'emitidas' ? [(f.retencionIRPF || 0).toFixed(2).replace('.', ',')] : []),
              (f.totalFactura || 0).toFixed(2).replace('.', ','),
              f.claveOperacion || '01',
            ].join(sep) + '\n';
          });
          downloadCSV(csv, 'libro_' + tipo + '_' + year + '_T' + trimestre + '.csv');
        };

        const renderLibro = (tipo: 'emitidas' | 'recibidas', libro: any) => {
          if (!libro) return <div className="p-8 text-center text-slate-500">No se pudieron cargar los datos.</div>;
          const terceroLabel = tipo === 'emitidas' ? 'NIF Destinatario' : 'NIF Proveedor';
          const nombreLabel = tipo === 'emitidas' ? 'Destinatario' : 'Proveedor';
          return (
            <div className="space-y-4">
              <div className="flex items-center gap-3 flex-wrap">
                <div className="bg-slate-800 rounded-lg px-3 py-1.5 text-sm">
                  <span className="text-slate-400">Periodo: </span>
                  <span className="text-white font-medium">{libro.periodo?.desde} - {libro.periodo?.hasta}</span>
                </div>
                <div className="ml-auto flex gap-2">
                  <button onClick={() => imprimirLibro(tipo)}
                    className="flex items-center gap-2 bg-slate-700 hover:bg-slate-600 text-white px-3 py-1.5 rounded-lg text-sm font-medium">
                    <Printer className="w-3.5 h-3.5" />Imprimir
                  </button>
                  <button onClick={() => exportarLibroCSV(tipo)}
                    className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded-lg text-sm font-medium">
                    <Download className="w-3.5 h-3.5" />CSV
                  </button>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-700">
                      <th className="text-left py-2 px-3 text-slate-400 font-medium text-xs">N Factura</th>
                      <th className="text-left py-2 px-3 text-slate-400 font-medium text-xs">Fecha</th>
                      <th className="text-left py-2 px-3 text-slate-400 font-medium text-xs">{terceroLabel}</th>
                      <th className="text-left py-2 px-3 text-slate-400 font-medium text-xs">{nombreLabel}</th>
                      <th className="text-left py-2 px-3 text-slate-400 font-medium text-xs">Descripcion</th>
                      <th className="text-right py-2 px-3 text-slate-400 font-medium text-xs">Base imp.</th>
                      <th className="text-center py-2 px-3 text-slate-400 font-medium text-xs">Tipo%</th>
                      <th className="text-right py-2 px-3 text-slate-400 font-medium text-xs">Cuota IVA</th>
                      {tipo === 'emitidas' && <th className="text-right py-2 px-3 text-slate-400 font-medium text-xs">IRPF</th>}
                      <th className="text-right py-2 px-3 text-slate-400 font-medium text-xs">Total</th>
                      <th className="text-center py-2 px-3 text-slate-400 font-medium text-xs">Clave</th>
                    </tr>
                  </thead>
                  <tbody>
                    {libro.facturas.map((f: any, i: number) => (
                      <tr key={i} className="border-b border-slate-800 hover:bg-slate-800/50">
                        <td className="py-1.5 px-3 text-white font-mono text-xs">{f.numero}</td>
                        <td className="py-1.5 px-3 text-slate-300 text-xs">{fmtDate(f.fecha)}</td>
                        <td className="py-1.5 px-3 text-slate-300 text-xs font-mono">{tipo === 'emitidas' ? f.cifCliente : f.cifProveedor}</td>
                        <td className="py-1.5 px-3 text-white text-xs max-w-[180px] truncate">{tipo === 'emitidas' ? f.cliente : f.proveedor}</td>
                        <td className="py-1.5 px-3 text-slate-400 text-xs max-w-[200px] truncate">{f.descripcion}</td>
                        <td className="py-1.5 px-3 text-right text-slate-300 text-xs">{fmt(f.baseImponible)}</td>
                        <td className="py-1.5 px-3 text-center text-slate-400 text-xs">{f.tipoIva}%</td>
                        <td className="py-1.5 px-3 text-right text-slate-300 text-xs">{fmt(f.cuotaIva)}</td>
                        {tipo === 'emitidas' && <td className="py-1.5 px-3 text-right text-red-400 text-xs">{f.retencionIRPF ? fmt(f.retencionIRPF) : '-'}</td>}
                        <td className="py-1.5 px-3 text-right text-white font-medium text-xs">{fmt(f.totalFactura)}</td>
                        <td className="py-1.5 px-3 text-center text-xs">
                          <span className={'px-1.5 py-0.5 rounded text-[10px] font-medium ' +
                            (f.claveOperacion === '01' ? 'bg-slate-700 text-slate-300' :
                             f.claveOperacion === '02' ? 'bg-blue-900/50 text-blue-300' : 'bg-purple-900/50 text-purple-300')}>
                            {f.claveOperacion}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-600 bg-slate-800/50">
                      <td colSpan={5} className="py-2 px-3 text-white font-bold text-xs">{libro.totales.numFacturas} facturas</td>
                      <td className="py-2 px-3 text-right text-white font-bold text-xs">{fmt(libro.totales.totalBase)}</td>
                      <td></td>
                      <td className="py-2 px-3 text-right text-white font-bold text-xs">{fmt(libro.totales.totalIva)}</td>
                      {tipo === 'emitidas' && <td className="py-2 px-3 text-right text-red-400 font-bold text-xs">{fmt(libro.totales.totalIRPF)}</td>}
                      <td className="py-2 px-3 text-right text-emerald-400 font-bold text-xs">{fmt(libro.totales.totalFacturado)}</td>
                      <td></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              {libro.totales.desglosePorTipo && libro.totales.desglosePorTipo.length > 0 && (
                <div className="bg-slate-800 rounded-lg p-3">
                  <p className="text-slate-400 text-xs font-medium mb-2">Desglose por tipo de IVA</p>
                  <div className="flex gap-4 flex-wrap">
                    {libro.totales.desglosePorTipo.map((d: any) => (
                      <div key={d.tipo} className="text-xs">
                        <span className="text-slate-400">IVA {d.tipo}%:</span>{' '}
                        <span className="text-white">Base {fmt(d.base)}</span>{' '}
                        <span className="text-emerald-400">Cuota {fmt(d.cuota)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        };

        return (
          <div className="space-y-6">
            <div className="bg-slate-900 rounded-xl border border-slate-800 overflow-hidden">
              <div className="p-4 border-b border-slate-800 flex items-center gap-3">
                <BookOpen className="w-5 h-5 text-indigo-400" />
                <h3 className="text-white font-semibold">Libro registro de facturas expedidas</h3>
                <span className="text-slate-500 text-sm">(Art. 63 RIVA)</span>
              </div>
              <div className="p-4">{renderLibro('emitidas', emitidas)}</div>
            </div>
            <div className="bg-slate-900 rounded-xl border border-slate-800 overflow-hidden">
              <div className="p-4 border-b border-slate-800 flex items-center gap-3">
                <BookOpen className="w-5 h-5 text-orange-400" />
                <h3 className="text-white font-semibold">Libro registro de facturas recibidas</h3>
                <span className="text-slate-500 text-sm">(Art. 64 RIVA)</span>
              </div>
              <div className="p-4">{renderLibro('recibidas', recibidas)}</div>
            </div>
          </div>
        );
      })()}

      {/* ======== MODELO 347 ======== */}
      {!loading && tab === 'modelo347' && data && (() => {
        const declarantes = data.declarantes || [];
        const exportar347CSV = () => {
          const rows = declarantes.map((d: any) =>
            `"${d.nif}";"${d.nombre}";"${d.tipo}";"${d.provincia}";${d.importeT1.toFixed(2)};${d.importeT2.toFixed(2)};${d.importeT3.toFixed(2)};${d.importeT4.toFixed(2)};${d.importeAnual.toFixed(2)};${d.numOperaciones}`
          );
          const csv = 'NIF;Nombre;Tipo;Provincia;T1;T2;T3;T4;Total;Operaciones\n' + rows.join('\n');
          downloadCSV(csv, `modelo347_${year}.csv`);
        };
        return (
          <div className="space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-white">Modelo 347 — Declaración anual de operaciones con terceros</h2>
                <p className="text-slate-400 text-sm">Ejercicio {data.ejercicio} · Umbral: {fmt(data.umbral)}</p>
              </div>
              <button onClick={exportar347CSV}
                className="flex items-center gap-2 px-3 py-1.5 bg-slate-800 text-slate-300 rounded-lg text-sm hover:bg-slate-700">
                <Download size={14} /> Exportar CSV
              </button>
            </div>
            {/* Summary */}
            <div className="grid grid-cols-3 gap-4">
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                <span className="text-sm text-slate-400">Total declarados</span>
                <p className="text-2xl font-bold text-white mt-1">{data.totalDeclarados}</p>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                <span className="text-sm text-slate-400">Clientes</span>
                <p className="text-2xl font-bold text-blue-400 mt-1">{declarantes.filter((d: any) => d.tipo === 'cliente').length}</p>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                <span className="text-sm text-slate-400">Volumen total declarado</span>
                <p className="text-2xl font-bold text-emerald-400 mt-1">{fmt(data.totalImporte)}</p>
              </div>
            </div>
            {/* Table */}
            {declarantes.length === 0 ? (
              <div className="text-center py-12 text-slate-500">No hay operaciones que superen el umbral de {fmt(data.umbral)}</div>
            ) : (
              <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400 text-xs uppercase tracking-wider">
                        <th className="text-left px-4 py-3 font-medium">NIF</th>
                        <th className="text-left px-4 py-3 font-medium">Nombre</th>
                        <th className="text-center px-4 py-3 font-medium">Tipo</th>
                        <th className="text-left px-3 py-3 font-medium">Provincia</th>
                        <th className="text-right px-3 py-3 font-medium">T1</th>
                        <th className="text-right px-3 py-3 font-medium">T2</th>
                        <th className="text-right px-3 py-3 font-medium">T3</th>
                        <th className="text-right px-3 py-3 font-medium">T4</th>
                        <th className="text-right px-4 py-3 font-medium">Total anual</th>
                        <th className="text-center px-3 py-3 font-medium">Ops</th>
                      </tr>
                    </thead>
                    <tbody>
                      {declarantes.map((d: any, i: number) => (
                        <tr key={i} className={'border-b border-slate-800/50 ' + (d.importeAnual >= 10000 ? 'bg-amber-500/5' : 'hover:bg-slate-800/30')}>
                          <td className="px-4 py-2.5 font-mono text-xs text-blue-400">{d.nif}</td>
                          <td className="px-4 py-2.5 text-white text-xs">{d.nombre}</td>
                          <td className="px-4 py-2.5 text-center">
                            <span className={'px-2 py-0.5 rounded-full text-xs ' + (d.tipo === 'cliente' ? 'bg-blue-500/20 text-blue-300' : 'bg-purple-500/20 text-purple-300')}>
                              {d.tipo === 'cliente' ? 'Cliente' : 'Proveedor'}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-slate-400 text-xs">{d.provincia || '-'}</td>
                          <td className="px-3 py-2.5 text-right text-slate-300 text-xs">{fmtNum(d.importeT1)}</td>
                          <td className="px-3 py-2.5 text-right text-slate-300 text-xs">{fmtNum(d.importeT2)}</td>
                          <td className="px-3 py-2.5 text-right text-slate-300 text-xs">{fmtNum(d.importeT3)}</td>
                          <td className="px-3 py-2.5 text-right text-slate-300 text-xs">{fmtNum(d.importeT4)}</td>
                          <td className="px-4 py-2.5 text-right font-semibold text-white">{fmt(d.importeAnual)}</td>
                          <td className="px-3 py-2.5 text-center text-slate-400">{d.numOperaciones}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* ======== MODELO 349 ======== */}
      {!loading && tab === 'modelo349' && data && (() => {
        const operaciones = data.operaciones || [];
        const claves = ['E', 'A', 'S', 'I'];
        const claveLabels: Record<string, string> = {
          E: 'Entregas intracomunitarias de bienes',
          A: 'Adquisiciones intracomunitarias de bienes',
          S: 'Prestaciones intracomunitarias de servicios',
          I: 'Adquisiciones intracomunitarias de servicios',
        };
        const exportar349CSV = () => {
          const rows = operaciones.map((o: any) =>
            `"${o.nifOperador}";"${o.nombre}";"${o.pais}";"${o.claveOperacion}";"${o.claveDescripcion}";${o.baseImponible.toFixed(2)};${o.numFacturas}`
          );
          const csv = 'NIF Operador;Nombre;País;Clave;Descripción;Base Imponible;Facturas\n' + rows.join('\n');
          downloadCSV(csv, `modelo349_${year}_T${trimestre}.csv`);
        };
        return (
          <div className="space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-white">Modelo 349 — Operaciones intracomunitarias</h2>
                <p className="text-slate-400 text-sm">Periodo: {data.periodo}</p>
              </div>
              <button onClick={exportar349CSV}
                className="flex items-center gap-2 px-3 py-1.5 bg-slate-800 text-slate-300 rounded-lg text-sm hover:bg-slate-700">
                <Download size={14} /> Exportar CSV
              </button>
            </div>
            {/* Summary */}
            <div className="grid grid-cols-3 gap-4">
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                <span className="text-sm text-slate-400">Total entregas</span>
                <p className="text-2xl font-bold text-emerald-400 mt-1">{fmt(data.totalEntregas)}</p>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                <span className="text-sm text-slate-400">Total adquisiciones</span>
                <p className="text-2xl font-bold text-blue-400 mt-1">{fmt(data.totalAdquisiciones)}</p>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                <span className="text-sm text-slate-400">Operadores UE</span>
                <p className="text-2xl font-bold text-white mt-1">{data.numOperadores}</p>
              </div>
            </div>
            {/* Grouped by clave */}
            {operaciones.length === 0 ? (
              <div className="text-center py-12 text-slate-500">No hay operaciones intracomunitarias en este periodo</div>
            ) : (
              <div className="space-y-4">
                {claves.filter(c => operaciones.some((o: any) => o.claveOperacion === c)).map(clave => (
                  <div key={clave} className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
                    <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
                      <div>
                        <span className="text-white font-semibold text-sm">Clave {clave}</span>
                        <span className="text-slate-400 text-xs ml-2">{claveLabels[clave]}</span>
                      </div>
                      <span className="text-emerald-400 font-bold text-sm">
                        {fmt(operaciones.filter((o: any) => o.claveOperacion === clave).reduce((s: number, o: any) => s + o.baseImponible, 0))}
                      </span>
                    </div>
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-slate-800 text-slate-400 text-xs uppercase tracking-wider">
                          <th className="text-left px-4 py-2 font-medium">NIF Operador</th>
                          <th className="text-left px-4 py-2 font-medium">Nombre</th>
                          <th className="text-center px-3 py-2 font-medium">País</th>
                          <th className="text-right px-4 py-2 font-medium">Base imponible</th>
                          <th className="text-center px-3 py-2 font-medium">Facturas</th>
                        </tr>
                      </thead>
                      <tbody>
                        {operaciones.filter((o: any) => o.claveOperacion === clave).map((o: any, i: number) => (
                          <tr key={i} className="border-b border-slate-800/50 hover:bg-slate-800/30">
                            <td className="px-4 py-2 font-mono text-xs text-blue-400">{o.nifOperador}</td>
                            <td className="px-4 py-2 text-white text-xs">{o.nombre}</td>
                            <td className="px-3 py-2 text-center"><span className="px-2 py-0.5 bg-slate-800 rounded text-xs text-slate-300">{o.pais}</span></td>
                            <td className="px-4 py-2 text-right font-semibold text-white">{fmt(o.baseImponible)}</td>
                            <td className="px-3 py-2 text-center text-slate-400">{o.numFacturas}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })()}

      {/* No data state */}
      {!loading && !data && (
        <div className="p-12 text-center text-slate-500">
          <BarChart3 className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p>No se han podido cargar los datos del informe.</p>
          <button onClick={cargar}
            className="mt-3 text-indigo-400 hover:text-indigo-300 text-sm underline">
            Reintentar
          </button>
        </div>
      )}
      </InformesErrorBoundary>
    </div>
  );
}
