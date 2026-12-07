import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CalendarDays, CalendarPlus, Check, List, X } from 'lucide-react';
import { LeaveCalendar } from '../components/LeaveCalendar';
import {
  Button, DataTable, EmptyState, Field, Notice, Page, SearchInput, SlideOver, StatusBadge, Tabs,
  date, dateRange, inputCls, matches, selectCls, tdCls, trCls, useConfirm, useTable, type Tone,
} from '../components/ui';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import type { Employee, LeaveBalance, LeaveRequestItem, LeaveStatus, LeaveType } from '../types/sirh';

const statusMap: Record<LeaveStatus, [string, Tone]> = {
  PENDING: ['En attente', 'warn'],
  APPROVED_BY_MANAGER: ['Avis manager favorable', 'accent'],
  APPROVED: ['Approuvé', 'ok'],
  REJECTED: ['Refusé', 'bad'],
  CANCELLED: ['Annulé', 'neutral'],
};

/** Jours ouvrables (tous sauf le dimanche), même règle que le backend. */
function computeInclusiveDays(start: string, end: string): string {
  if (!start || !end || end < start) return '1';
  const cursor = new Date(`${start}T00:00:00Z`);
  const last = new Date(`${end}T00:00:00Z`);
  let days = 0;
  while (cursor <= last) {
    if (cursor.getUTCDay() !== 0) days += 1;
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return String(Math.max(days, 0));
}

/** Aujourd'hui, ou lundi si l'on est dimanche (jour non ouvrable). */
function defaultLeaveDate(): string {
  const d = new Date();
  if (d.getDay() === 0) d.setDate(d.getDate() + 1);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export default function LeavesPage() {
  const { user, hasAnyRole } = useAuth();
  const isManager = hasAnyRole('ROLE_MANAGER', 'ROLE_HR_DIRECTOR', 'ROLE_ADMIN');
  const isHr = hasAnyRole('ROLE_ADMIN', 'ROLE_HR_DIRECTOR', 'ROLE_HR_MANAGER');

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');
  const [types, setTypes] = useState<LeaveType[]>([]);
  const [balances, setBalances] = useState<LeaveBalance[]>([]);
  const [requests, setRequests] = useState<LeaveRequestItem[]>([]);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [leaveTypeId, setLeaveTypeId] = useState('');
  const [startDate, setStartDate] = useState(defaultLeaveDate);
  const [endDate, setEndDate] = useState(defaultLeaveDate);
  const [totalDays, setTotalDays] = useState('1');
  const [reason, setReason] = useState('');
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'todo' | 'all'>('todo');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [params, setParams] = useSearchParams();
  const view = params.get('vue') === 'calendrier' ? 'calendar' : 'list';
  const navigate = useNavigate();
  const confirm = useConfirm();

  const loadData = async () => {
    try {
      const [tRes, bRes] = await Promise.all([
        api.get<LeaveType[]>('/leaves/types'),
        api.get<LeaveBalance[]>('/leaves/my-balances'),
      ]);
      setTypes(tRes.data);
      setBalances(bRes.data);
      if (tRes.data.length > 0 && !leaveTypeId) {
        setLeaveTypeId(String(tRes.data[0].id));
      }

      if (isManager || isHr) {
        const [reqRes, empRes] = await Promise.all([
          api.get<LeaveRequestItem[]>('/leaves'),
          api.get<Employee[]>('/employees').catch(() => ({ data: [] as Employee[] })),
        ]);
        setRequests(reqRes.data);
        setEmployees(empRes.data);
        if (empRes.data.length > 0 && !selectedEmployeeId) {
          const ownEmp = empRes.data.find((e) => e.workEmail === user?.email);
          setSelectedEmployeeId(String(ownEmp ? ownEmp.id : empRes.data[0].id));
        }
      } else {
        const reqRes = await api.get<LeaveRequestItem[]>('/leaves/my-requests');
        setRequests(reqRes.data);
      }
    } catch {
      setError('Impossible de charger les demandes de congé. Rechargez la page pour réessayer.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleStartDateChange = (val: string) => {
    setStartDate(val);
    const nextEnd = endDate < val ? val : endDate;
    if (endDate < val) setEndDate(val);
    setTotalDays(computeInclusiveDays(val, nextEnd));
  };

  const handleEndDateChange = (val: string) => {
    setEndDate(val);
    setTotalDays(computeInclusiveDays(startDate, val));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      await api.post('/leaves', {
        employeeId: (isManager || isHr) && selectedEmployeeId ? Number(selectedEmployeeId) : null,
        leaveTypeId: Number(leaveTypeId),
        startDate,
        endDate,
        totalDays: Number(totalDays),
        reason,
      });
      setReason('');
      setOpen(false);
      setSuccess('Demande de congé envoyée.');
      await loadData();
    } catch (err: any) {
      setError(
        err.response?.data?.message ||
          err.response?.data?.error ||
          'Erreur lors de la demande de congé.'
      );
    }
  };

  const handleDecision = async (r: LeaveRequestItem, endpoint: 'manager-review' | 'hr-approve', approved: boolean) => {
    const id = r.id;
    if (!approved) {
      const ok = await confirm({
        title: `Refuser la demande de ${r.employeeFullName} ?`,
        body: `${r.leaveTypeName}, du ${date(r.startDate)} au ${date(r.endDate)} (${r.totalDays} j).`,
        confirmLabel: 'Refuser la demande',
      });
      if (!ok) return;
    }
    setError('');
    setSuccess('');
    try {
      await api.patch(`/leaves/${id}/${endpoint}`, {
        approved,
        comment: approved ? 'Validé' : 'Refusé',
      });
      setSuccess(approved ? 'Demande validée.' : 'Demande refusée.');
      await loadData();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Action impossible sur cette demande.');
    }
  };

  const approver = isManager || isHr;
  const needsMe = (r: LeaveRequestItem) =>
    (r.status === 'PENDING' && (isManager || isHr)) || (r.status === 'APPROVED_BY_MANAGER' && isHr);
  const todo = requests.filter(needsMe);
  const base = approver && tab === 'todo' ? todo : requests;
  const shown = base.filter((r) => matches(query, r.employeeFullName, r.leaveTypeName));
  const table = useTable(
    shown,
    {
      employee: (r) => r.employeeFullName,
      type: (r) => r.leaveTypeName,
      start: (r) => r.startDate,
      days: (r) => Number(r.totalDays),
      status: (r) => statusMap[r.status]?.[0],
    },
    { key: 'start', dir: 'desc' }
  );

  const openCreate = (day?: string) => {
    setError('');
    setSuccess('');
    if (day) {
      setStartDate(day);
      setEndDate(day);
      setTotalDays(computeInclusiveDays(day, day));
    }
    setOpen(true);
  };

  // View modes of the same records: one page, shared search, toggle stays put.
  const viewToggle = (
    <div role="radiogroup" aria-label="Affichage" className="inline-flex shrink-0 p-0.5 rounded-lg bg-slate-100 ml-auto">
      {([['list', 'Liste', List], ['calendar', 'Calendrier', CalendarDays]] as const).map(([value, label, Icon]) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={view === value}
          onClick={() => setParams(value === 'calendar' ? { vue: 'calendrier' } : {}, { replace: true })}
          className={`h-8 pointer-coarse:h-11 px-3 rounded-md inline-flex items-center gap-1.5 text-sm cursor-pointer ${
            view === value ? 'bg-white text-slate-900 shadow-xs font-medium' : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <Icon className="w-4 h-4" strokeWidth={1.75} aria-hidden />
          {label}
        </button>
      ))}
    </div>
  );
  const search = approver ? (
    <SearchInput value={query} onChange={setQuery} placeholder="Employé ou type de congé" label="Rechercher une demande" />
  ) : null;

  return (
    <Page
      title="Congés & Absences"
      description="Les demandes passent par le manager direct puis par la direction RH. Le dimanche n'est pas compté."
      actions={<Button icon={CalendarPlus} onClick={() => openCreate()}>Demander un congé</Button>}
    >
      {error && !open && <Notice tone="error" onClose={() => setError('')}>{error}</Notice>}
      {success && <Notice tone="success" onClose={() => setSuccess('')}>{success}</Notice>}

      {approver && (
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { value: 'todo', label: 'À traiter', count: todo.length },
            { value: 'all', label: 'Toutes les demandes', count: requests.length },
          ]}
        />
      )}

      {view === 'calendar' ? (
        <LeaveCalendar
          requests={shown}
          toolbar={<>{search}{viewToggle}</>}
          onCreate={openCreate}
          onOpen={approver ? (r) => navigate(`/employees/${r.employeeId}`) : undefined}
        />
      ) : (
      <DataTable
        toolbar={<>{search}{viewToggle}</>}
        columns={[
          ...(approver ? [{ label: 'Employé', sort: 'employee' }] : [{ label: 'Type', sort: 'type' }]),
          { label: 'Période', sort: 'start' },
          { label: 'Jours', align: 'right' as const, sort: 'days' },
          { label: 'Statut', sort: 'status' },
          ...(approver ? [{ label: 'Décision', align: 'right' as const }] : []),
        ]}
        loading={loading}
        table={table}
        empty={
          approver && tab === 'todo' && !query ? (
            <EmptyState
              title="Rien à traiter"
              body="Toutes les demandes en attente ont reçu une décision."
              action={requests.length > 0 && <Button variant="secondary" onClick={() => setTab('all')}>Voir toutes les demandes</Button>}
            />
          ) : query ? (
            <EmptyState
              title="Aucune demande ne correspond"
              body="Essayez un autre nom ou type de congé."
              action={<Button variant="secondary" onClick={() => setQuery('')}>Effacer la recherche</Button>}
            />
          ) : (
            <EmptyState
              title="Aucune demande de congé"
              body="Vos demandes et leur avancement apparaîtront ici."
              action={<Button variant="secondary" icon={CalendarPlus} onClick={() => setOpen(true)}>Demander un congé</Button>}
            />
          )
        }
      >
        {table.rows.map((r) => (
          <tr key={r.id} className={trCls}>
            {approver ? (
              <td className={tdCls}>
                <div className="font-medium text-slate-900 whitespace-nowrap">{r.employeeFullName}</div>
                <div className="text-xs text-slate-500">{r.leaveTypeName}</div>
              </td>
            ) : (
              <td className={`${tdCls} text-slate-700 whitespace-nowrap`}>{r.leaveTypeName}</td>
            )}
            <td className={`${tdCls} text-slate-600 whitespace-nowrap`}>{dateRange(r.startDate, r.endDate)}</td>
            <td className={`${tdCls} text-right text-slate-900 tabular-nums`}>{r.totalDays} j</td>
            <td className={tdCls}><StatusBadge status={r.status} map={statusMap} /></td>
            {approver && (
              <td className={`${tdCls} text-right whitespace-nowrap`}>
                <div className="inline-flex gap-2">
                  {/* « Valider RH » already approves a pending request: HR users skip the manager step. */}
                  {r.status === 'PENDING' && isManager && !isHr && (
                    <Button size="sm" variant="secondary" icon={Check} onClick={() => handleDecision(r, 'manager-review', true)}>
                      Donner un avis favorable
                    </Button>
                  )}
                  {(r.status === 'PENDING' || r.status === 'APPROVED_BY_MANAGER') && isHr && (
                    <Button size="sm" icon={Check} onClick={() => handleDecision(r, 'hr-approve', true)}>
                      Valider RH
                    </Button>
                  )}
                  {r.status === 'PENDING' && isManager && (
                    <Button size="sm" variant="danger-ghost" icon={X} onClick={() => handleDecision(r, 'manager-review', false)}>
                      Refuser
                    </Button>
                  )}
                </div>
              </td>
            )}
          </tr>
        ))}
      </DataTable>
      )}

      <SlideOver
        open={open}
        title="Nouvelle demande de congé"
        description="Le nombre de jours est calculé à partir des dates. Les RH peuvent le réduire pour un jour férié."
        onClose={() => setOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>Annuler</Button>
            <Button type="submit" form="leave-form">Envoyer la demande</Button>
          </>
        }
      >
        <form id="leave-form" onSubmit={handleSubmit} className="space-y-5">
          {error && <Notice tone="error">{error}</Notice>}
          {approver && (
            <Field label="Employé" required>
              <select required value={selectedEmployeeId} onChange={(e) => setSelectedEmployeeId(e.target.value)} className={selectCls}>
                {employees.length === 0 && <option value="">Aucun employé créé</option>}
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>{emp.matricule} — {emp.firstName} {emp.lastName}</option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Type de congé" required>
            <select value={leaveTypeId} onChange={(e) => setLeaveTypeId(e.target.value)} className={selectCls}>
              {types.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Du" required>
              <input type="date" required value={startDate} onChange={(e) => handleStartDateChange(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Au" required>
              <input type="date" required value={endDate} onChange={(e) => handleEndDateChange(e.target.value)} className={inputCls} />
            </Field>
          </div>
          <Field label="Jours ouvrables" required hint="Dimanche exclu.">
            <input type="number" step="0.5" min="0.5" required value={totalDays} onChange={(e) => setTotalDays(e.target.value)} className={inputCls} />
          </Field>
          <Field label="Motif">
            <input placeholder="Facultatif" value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls} />
          </Field>

          {balances.length > 0 && (
            <div className="rounded-lg border border-slate-200">
              <div className="px-4 py-2.5 text-sm font-medium text-slate-700 border-b border-slate-200">Mes soldes</div>
              <dl className="divide-y divide-slate-200">
                {balances.map((b) => (
                  <div key={b.id} className="flex items-baseline justify-between px-4 py-2.5 text-sm">
                    <dt className="text-slate-600">{b.leaveTypeName}</dt>
                    <dd className="tabular-nums">
                      <span className="font-medium text-slate-900">{b.remainingDays} j</span>
                      <span className="text-slate-400"> / {b.allocatedDays} j</span>
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </form>
      </SlideOver>
    </Page>
  );
}
