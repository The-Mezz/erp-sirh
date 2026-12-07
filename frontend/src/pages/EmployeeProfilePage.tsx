/*
 * Detail / Record (page pattern 2): one employee. Status and key facts replace the
 * description; each tab loads on its own and owns its loading, empty and error state.
 * Tabs appear only for roles that can read their data.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ChevronRight, Pencil } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import type { Contract, Employee, Evaluation, LeaveRequestItem, Payslip, RoleName } from '../types/sirh';
import {
  Button, DataTable, EmptyState, Notice, StatusBadge, Tabs, date, dateRange, mad, tdCls, trCls, type Tone,
} from '../components/ui';

const HR: RoleName[] = ['ROLE_ADMIN', 'ROLE_HR_DIRECTOR', 'ROLE_HR_MANAGER'];

const employeeStatus: Record<Employee['status'], [string, Tone]> = {
  ACTIVE: ['Actif', 'ok'],
  ON_LEAVE: ['En congé', 'warn'],
  SUSPENDED: ['Suspendu', 'neutral'],
  TERMINATED: ['Sorti', 'bad'],
};
const contractStatus: Record<Contract['status'], [string, Tone]> = {
  ACTIVE: ['Actif', 'ok'],
  PENDING: ['En attente', 'warn'],
  EXPIRED: ['Expiré', 'neutral'],
  TERMINATED: ['Clôturé', 'bad'],
};
const leaveStatus: Record<LeaveRequestItem['status'], [string, Tone]> = {
  PENDING: ['En attente', 'warn'],
  APPROVED_BY_MANAGER: ['Avis manager favorable', 'accent'],
  APPROVED: ['Approuvé', 'ok'],
  REJECTED: ['Refusé', 'bad'],
  CANCELLED: ['Annulé', 'neutral'],
};
const payslipStatus: Record<Payslip['status'], [string, Tone]> = {
  DRAFT: ['Brouillon', 'warn'],
  VALIDATED: ['Validé', 'accent'],
  PAID: ['Payé', 'ok'],
};
const evaluationStatus: Record<Evaluation['status'], [string, Tone]> = {
  DRAFT: ['Brouillon', 'neutral'],
  SUBMITTED: ['À lire', 'warn'],
  ACKNOWLEDGED: ['Lue', 'ok'],
};

type Tab = 'info' | 'contracts' | 'leaves' | 'payslips' | 'evaluations';

/** Loads one tab's data when the tab is first shown. */
function useTabData<T>(active: boolean, load: () => Promise<T[]>) {
  const [state, setState] = useState<{ rows: T[]; loading: boolean; error: boolean; started: boolean }>({
    rows: [],
    loading: true,
    error: false,
    started: false,
  });
  useEffect(() => {
    if (!active || state.started) return;
    setState((s) => ({ ...s, started: true }));
    load()
      .then((rows) => setState({ rows, loading: false, error: false, started: true }))
      .catch(() => setState({ rows: [], loading: false, error: true, started: true }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);
  return state;
}

function TabError() {
  return <Notice tone="error">Impossible de charger cet onglet. Rechargez la page pour réessayer.</Notice>;
}

export default function EmployeeProfilePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { hasAnyRole } = useAuth();
  const canEdit = hasAnyRole(...HR);
  const canContracts = hasAnyRole(...HR, 'ROLE_PAYROLL_MANAGER');
  const canLeaves = hasAnyRole(...HR, 'ROLE_MANAGER');
  const canPayslips = hasAnyRole('ROLE_ADMIN', 'ROLE_HR_DIRECTOR', 'ROLE_PAYROLL_MANAGER');
  const canEvaluations = hasAnyRole(...HR, 'ROLE_MANAGER');

  const [employee, setEmployee] = useState<Employee | null>(null);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<Tab>('info');
  const employeeId = Number(id);

  useEffect(() => {
    setEmployee(null);
    setFailed(false);
    api.get<Employee>(`/employees/${employeeId}`).then((r) => setEmployee(r.data)).catch(() => setFailed(true));
  }, [employeeId]);

  const mine = <T extends { employeeId: number }>(rows: T[]) => rows.filter((r) => r.employeeId === employeeId);
  const contracts = useTabData(tab === 'contracts', () =>
    api.get<Contract[]>('/contracts', { params: { employeeId } }).then((r) => r.data)
  );
  const leaves = useTabData(tab === 'leaves', () => api.get<LeaveRequestItem[]>('/leaves').then((r) => mine(r.data)));
  const payslips = useTabData(tab === 'payslips', () => api.get<Payslip[]>('/payslips').then((r) => mine(r.data)));
  const evaluations = useTabData(tab === 'evaluations', () => api.get<Evaluation[]>('/evaluations').then((r) => mine(r.data)));

  if (failed) {
    return (
      <div className="space-y-6">
        <Breadcrumb name="Fiche introuvable" />
        <Notice tone="error">
          Cette fiche n'existe pas ou n'est pas accessible avec votre rôle. <Link to="/employees" className="underline">Revenir aux employés</Link>
        </Notice>
      </div>
    );
  }

  if (!employee) {
    return (
      <div className="space-y-6 skeleton-in" aria-busy="true">
        <div className="h-4 w-40 rounded bg-slate-200 animate-pulse" />
        <div className="h-8 w-64 rounded-lg bg-slate-200 animate-pulse" />
        <div className="h-4 w-96 max-w-full rounded bg-slate-200 animate-pulse" />
        <span className="sr-only">Chargement de la fiche…</span>
      </div>
    );
  }

  const name = `${employee.firstName} ${employee.lastName}`;
  const facts = [
    employee.matricule,
    employee.positionTitle,
    employee.departmentName,
    `Embauché${employee.gender === 'F' ? 'e' : ''} le ${date(employee.hireDate)}`,
  ].filter(Boolean);

  const tabs = [
    { value: 'info' as Tab, label: 'Informations' },
    ...(canContracts ? [{ value: 'contracts' as Tab, label: 'Contrats' }] : []),
    ...(canLeaves ? [{ value: 'leaves' as Tab, label: 'Congés' }] : []),
    ...(canPayslips ? [{ value: 'payslips' as Tab, label: 'Bulletins' }] : []),
    ...(canEvaluations ? [{ value: 'evaluations' as Tab, label: 'Évaluations' }] : []),
  ];

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Breadcrumb name={name} />
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <span className="w-12 h-12 shrink-0 rounded-full bg-slate-100 text-slate-600 grid place-items-center text-base font-medium" aria-hidden>
              {employee.firstName.charAt(0)}
              {employee.lastName.charAt(0)}
            </span>
            <div className="min-w-0">
              <h2 className="text-2xl font-semibold text-slate-900">{name}</h2>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-sm text-slate-500">
                <StatusBadge status={employee.status} map={employeeStatus} />
                {facts.map((f, i) => (
                  <span key={i} className={i === 0 ? 'font-mono' : ''}>
                    {f}
                  </span>
                ))}
              </div>
            </div>
          </div>
          {canEdit && (
            <Button variant="secondary" icon={Pencil} onClick={() => navigate(`/employees?edit=${employee.id}`)}>
              Modifier la fiche
            </Button>
          )}
        </header>
      </div>

      {/* Tab labels never wrap: the row scrolls on narrow screens. */}
      <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
        <Tabs value={tab} onChange={setTab} tabs={tabs} />
      </div>

      <div role="tabpanel">
        {tab === 'info' && <InfoTab employee={employee} />}

        {tab === 'contracts' &&
          (contracts.error ? (
            <TabError />
          ) : (
            <DataTable
              loading={contracts.loading}
              isEmpty={contracts.rows.length === 0}
              empty={
                <EmptyState
                  title="Aucun contrat"
                  body="Sans contrat actif, l'employé ne peut pas recevoir de bulletin."
                  action={canEdit && <Button variant="secondary" onClick={() => navigate('/contracts')}>Aller aux contrats</Button>}
                />
              }
              columns={[{ label: 'Type' }, { label: 'Période' }, { label: 'Horaire' }, { label: 'Salaire de base', align: 'right' }, { label: 'Statut' }]}
            >
              {[...contracts.rows].sort((a, b) => b.startDate.localeCompare(a.startDate)).map((c) => (
                <tr key={c.id} className={trCls}>
                  <td className={`${tdCls} font-medium text-slate-900`}>{c.contractType}</td>
                  <td className={`${tdCls} text-slate-600 whitespace-nowrap`}>{date(c.startDate)} – {c.endDate ? date(c.endDate) : 'sans fin'}</td>
                  <td className={`${tdCls} text-slate-600`}>{c.workingHoursPerWeek} h/sem.</td>
                  <td className={`${tdCls} text-right tabular-nums text-slate-900`}>{mad(c.baseSalary)}</td>
                  <td className={tdCls}><StatusBadge status={c.status} map={contractStatus} /></td>
                </tr>
              ))}
            </DataTable>
          ))}

        {tab === 'leaves' &&
          (leaves.error ? (
            <TabError />
          ) : (
            <DataTable
              loading={leaves.loading}
              isEmpty={leaves.rows.length === 0}
              empty={<EmptyState title="Aucune demande de congé" body="Les demandes de l'employé et leur décision apparaîtront ici." action={<Button variant="secondary" onClick={() => navigate('/leaves')}>Aller aux congés</Button>} />}
              columns={[{ label: 'Type' }, { label: 'Période' }, { label: 'Jours', align: 'right' }, { label: 'Statut' }]}
            >
              {[...leaves.rows].sort((a, b) => b.startDate.localeCompare(a.startDate)).map((l) => (
                <tr key={l.id} className={trCls}>
                  <td className={`${tdCls} text-slate-900`}>{l.leaveTypeName}</td>
                  <td className={`${tdCls} text-slate-600 whitespace-nowrap`}>{dateRange(l.startDate, l.endDate)}</td>
                  <td className={`${tdCls} text-right tabular-nums`}>{l.totalDays} j</td>
                  <td className={tdCls}><StatusBadge status={l.status} map={leaveStatus} /></td>
                </tr>
              ))}
            </DataTable>
          ))}

        {tab === 'payslips' &&
          (payslips.error ? (
            <TabError />
          ) : (
            <DataTable
              loading={payslips.loading}
              isEmpty={payslips.rows.length === 0}
              empty={<EmptyState title="Aucun bulletin" body="Les bulletins générés pour cet employé apparaîtront ici, chaque mois." action={<Button variant="secondary" onClick={() => navigate('/payroll')}>Aller à la paie</Button>} />}
              columns={[{ label: 'Période' }, { label: 'Brut', align: 'right' }, { label: 'Net à payer', align: 'right' }, { label: 'Statut' }]}
            >
              {[...payslips.rows]
                .sort((a, b) => b.periodYear * 100 + b.periodMonth - (a.periodYear * 100 + a.periodMonth))
                .map((p) => (
                  <tr key={p.id} className={trCls}>
                    <td className={`${tdCls} text-slate-900 capitalize`}>
                      {new Date(p.periodYear, p.periodMonth - 1, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}
                    </td>
                    <td className={`${tdCls} text-right tabular-nums text-slate-600`}>{mad(p.grossSalary)}</td>
                    <td className={`${tdCls} text-right tabular-nums font-medium text-slate-900`}>{mad(p.netSalary)}</td>
                    <td className={tdCls}><StatusBadge status={p.status} map={payslipStatus} /></td>
                  </tr>
                ))}
            </DataTable>
          ))}

        {tab === 'evaluations' &&
          (evaluations.error ? (
            <TabError />
          ) : (
            <DataTable
              loading={evaluations.loading}
              isEmpty={evaluations.rows.length === 0}
              empty={<EmptyState title="Aucune évaluation" body="Les bilans de performance de l'employé apparaîtront ici." action={<Button variant="secondary" onClick={() => navigate('/evaluations')}>Aller aux évaluations</Button>} />}
              columns={[{ label: 'Période' }, { label: 'Évaluateur' }, { label: 'Note', align: 'right' }, { label: 'Statut' }]}
            >
              {[...evaluations.rows].sort((a, b) => (b.reviewDate ?? '').localeCompare(a.reviewDate ?? '')).map((ev) => (
                <tr key={ev.id} className={trCls}>
                  <td className={`${tdCls} text-slate-900`}>{ev.reviewPeriod}</td>
                  <td className={`${tdCls} text-slate-600`}>{ev.evaluatorFullName}</td>
                  <td className={`${tdCls} text-right tabular-nums`}>{ev.overallScore != null ? `${ev.overallScore.toFixed(1)} / 5` : '—'}</td>
                  <td className={tdCls}><StatusBadge status={ev.status} map={evaluationStatus} /></td>
                </tr>
              ))}
            </DataTable>
          ))}
      </div>
    </div>
  );
}

function Breadcrumb({ name }: { name: string }) {
  return (
    <nav aria-label="Fil d'Ariane" className="flex items-center gap-1.5 text-sm text-slate-500">
      <Link to="/employees" className="hover:text-slate-900">Employés</Link>
      <ChevronRight className="w-3.5 h-3.5" aria-hidden />
      <span className="text-slate-900 truncate" aria-current="page">{name}</span>
    </nav>
  );
}

function InfoTab({ employee: e }: { employee: Employee }) {
  const rows: [string, ReactNode][] = [
    ['CIN', e.cin],
    ['Genre', e.gender === 'F' ? 'Femme' : e.gender === 'M' ? 'Homme' : null],
    ['Date de naissance', e.dateOfBirth ? date(e.dateOfBirth) : null],
    ['Téléphone', e.phone],
    ['E-mail professionnel', e.workEmail],
    ['E-mail personnel', e.personalEmail],
    ['Adresse', e.address],
    ['Manager', e.managerFullName],
    ['N° CNSS', e.cnssNumber],
    ['Personnes à charge', e.dependents != null ? String(e.dependents) : null],
    ['RIB bancaire', e.bankRib ? <span className="font-mono">{e.bankRib}</span> : null],
  ];
  return (
    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-12 max-w-4xl">
      {rows.map(([label, value]) => (
        <div key={label} className="flex items-baseline justify-between gap-6 py-3 border-b border-slate-200">
          <dt className="text-sm text-slate-500 shrink-0">{label}</dt>
          <dd className="text-sm text-slate-900 text-right min-w-0 break-words">{value || <span className="text-slate-400">Non renseigné</span>}</dd>
        </div>
      ))}
    </dl>
  );
}
