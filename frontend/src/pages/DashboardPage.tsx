/*
 * Dashboard / Overview (page pattern 4): KPI strip, primary chart, supporting lists.
 * Read-only: every panel links out to its module. Each panel appears only for the
 * roles that can read its data, so the API never answers 403 here.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { canAccess } from '../config/access';
import type { Contract, ContractType, DashboardSummary, LeaveRequestItem, Payslip, RoleName } from '../types/sirh';
import { Loading, Notice, Panel, dateRange, mad } from '../components/ui';
import { BarList, ColumnChart, type Datum } from '../components/charts';

const PAYROLL: RoleName[] = ['ROLE_ADMIN', 'ROLE_HR_DIRECTOR', 'ROLE_PAYROLL_MANAGER'];
const CONTRACTS: RoleName[] = ['ROLE_ADMIN', 'ROLE_HR_DIRECTOR', 'ROLE_HR_MANAGER', 'ROLE_PAYROLL_MANAGER'];
const LEAVES: RoleName[] = ['ROLE_ADMIN', 'ROLE_HR_DIRECTOR', 'ROLE_HR_MANAGER', 'ROLE_MANAGER'];

const contractLabels: Record<ContractType, string> = {
  CDI: 'CDI',
  CDD: 'CDD',
  ANAPEC: 'ANAPEC',
  STAGE: 'Stage',
  FREELANCE: 'Freelance',
};

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Monday and Sunday of the current week, as yyyy-mm-dd. */
function thisWeek() {
  const d = new Date();
  const monday = new Date(d);
  monday.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return { from: iso(monday), to: iso(sunday) };
}

/** Net payroll per month for the last six months, current month last. */
function payrollTrend(payslips: Payslip[]): Datum[] {
  const now = new Date();
  return Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
    const month = d.getMonth() + 1;
    const year = d.getFullYear();
    const slips = payslips.filter((p) => p.periodMonth === month && p.periodYear === year);
    return {
      key: `${year}-${month}`,
      label: d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }),
      short: d.toLocaleDateString('fr-FR', { month: 'short' }),
      value: slips.reduce((sum, p) => sum + Number(p.netSalary), 0),
      detail: `${slips.length} bulletin${slips.length > 1 ? 's' : ''}`,
    };
  });
}

const compactMad = (v: number) =>
  v >= 1000 ? `${(v / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} k MAD` : mad(v);

export default function DashboardPage() {
  const { user, hasAnyRole } = useAuth();
  const canPayroll = hasAnyRole(...PAYROLL);
  const canContracts = hasAnyRole(...CONTRACTS);
  const canLeaves = hasAnyRole(...LEAVES);

  const [data, setData] = useState<DashboardSummary | null>(null);
  const [payslips, setPayslips] = useState<Payslip[]>([]);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequestItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const optional = <T,>(allowed: boolean, url: string, set: (v: T[]) => void) =>
      allowed ? api.get<T[]>(url).then((r) => set(r.data)).catch(() => {}) : Promise.resolve();
    Promise.all([
      api.get<DashboardSummary>('/reporting/dashboard').then((res) => setData(res.data)).catch(() => {}),
      optional<Payslip>(canPayroll, '/payslips', setPayslips),
      optional<Contract>(canContracts, '/contracts', setContracts),
      optional<LeaveRequestItem>(canLeaves, '/leaves', setLeaves),
    ]).finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading) return <Loading label="Chargement des indicateurs RH" />;
  if (!data) return <Notice tone="error">Impossible de charger le tableau de bord. Rechargez la page pour réessayer.</Notice>;

  const today = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const month = new Date().toLocaleDateString('fr-FR', { month: 'long' });
  const presentRate = data.activeEmployees > 0 ? Math.round((data.todayAttendances / data.activeEmployees) * 100) : 0;

  const stats = [
    { label: 'Collaborateurs actifs', value: data.activeEmployees, sub: `${data.totalEmployees} fiches au total` },
    { label: "Présents aujourd'hui", value: data.todayAttendances, sub: data.activeEmployees ? `${presentRate} % de l'effectif actif` : 'Aucun effectif actif' },
    { label: `Masse salariale nette, ${month}`, value: mad(data.currentMonthNetPayroll), sub: 'Bulletins générés ce mois' },
    { label: 'Départements', value: data.totalDepartments, sub: `${data.totalTrainings} formations au catalogue` },
  ];

  const todo = [
    { to: '/leaves', label: 'Demandes de congé en attente', count: data.pendingLeaveRequests },
    { to: '/recruitment', label: "Offres d'emploi publiées", count: data.openJobOffers },
    { to: '/trainings', label: 'Formations au catalogue', count: data.totalTrainings },
    { to: '/payroll', label: 'Bulletins à valider', count: canPayroll ? payslips.filter((p) => p.status === 'DRAFT').length : null },
  ].filter((t) => canAccess(t.to, user?.roles));

  const departments: Datum[] = [...data.headcountByDepartment]
    .sort((a, b) => b.employeeCount - a.employeeCount)
    .map((d) => ({ key: d.departmentCode, label: d.departmentName, value: d.employeeCount }));

  const byType: Datum[] = (Object.keys(contractLabels) as ContractType[])
    .map((t) => ({ key: t, label: contractLabels[t], value: contracts.filter((c) => c.status === 'ACTIVE' && c.contractType === t).length }))
    .filter((d) => d.value > 0)
    .sort((a, b) => b.value - a.value);

  const week = thisWeek();
  const absent = leaves
    .filter((l) => l.status === 'APPROVED' && l.startDate <= week.to && l.endDate >= week.from)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));

  const trend = payrollTrend(payslips);

  return (
    <div className="space-y-8">
      <header>
        <p className="text-sm text-slate-500 first-letter:uppercase">{today}</p>
        <h2 className="text-2xl font-semibold text-slate-900 mt-1">Tableau de bord RH</h2>
      </header>

      <section className="bg-white rounded-xl border border-slate-200 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 divide-slate-200">
        {stats.map((s, i) => (
          <div
            key={s.label}
            className={`px-6 py-5 ${i > 0 ? 'lg:border-l lg:border-slate-200' : ''} ${i % 2 === 1 ? 'sm:border-l sm:border-slate-200' : ''} ${i >= 2 ? 'sm:border-t sm:border-slate-200 lg:border-t-0' : ''}`}
          >
            <p className="text-sm text-slate-500">{s.label}</p>
            <p className="text-2xl font-semibold text-slate-900 mt-2 tabular-nums">{s.value}</p>
            <p className="text-xs text-slate-500 mt-1">{s.sub}</p>
          </div>
        ))}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {canPayroll && (
          <Panel
            title="Masse salariale, 6 mois"
            className="lg:col-span-2"
            actions={<Link to="/payroll" className="text-sm text-indigo-700 hover:underline">Voir la paie</Link>}
          >
            <ColumnChart data={trend} title="Masse salariale nette par mois" format={compactMad} />
          </Panel>
        )}

        <Panel title="À suivre" flush className={canPayroll ? '' : 'lg:col-span-3'}>
          <ul className="divide-y divide-slate-200">
            {todo.map((t) => (
              <li key={t.to}>
                <Link to={t.to} className="flex items-center gap-3 px-6 py-4 hover:bg-slate-50">
                  <span className="flex-1 text-sm text-slate-700">{t.label}</span>
                  {t.count != null && <span className="text-sm font-medium text-slate-900 tabular-nums">{t.count}</span>}
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Panel title="Effectifs par département">
          <BarList data={departments} title="Effectifs par département" empty="Aucun département." />
        </Panel>

        {canContracts && (
          <Panel title="Contrats actifs par type">
            <BarList data={byType} title="Contrats actifs par type" empty="Aucun contrat actif." />
          </Panel>
        )}

        {canLeaves && (
          <Panel
            title="Absents cette semaine"
            flush
          >
            {absent.length === 0 ? (
              <p className="px-6 py-5 text-sm text-slate-500">Aucun congé approuvé cette semaine.</p>
            ) : (
              <ul className="divide-y divide-slate-200">
                {absent.map((l) => (
                  <li key={l.id} className="px-6 py-3 flex items-baseline justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 truncate">{l.employeeFullName}</div>
                      <div className="text-xs text-slate-500">{l.leaveTypeName}</div>
                    </div>
                    <span className="text-sm text-slate-600 whitespace-nowrap">{dateRange(l.startDate, l.endDate)}</span>
                  </li>
                ))}
              </ul>
            )}
            <Link to="/leaves?vue=calendrier" className="flex items-center justify-between px-6 py-3 border-t border-slate-200 text-sm text-indigo-700 hover:bg-slate-50">
              Ouvrir le calendrier des congés
              <ChevronRight className="w-4 h-4" aria-hidden />
            </Link>
          </Panel>
        )}
      </div>
    </div>
  );
}
