import { useEffect, useState, type FormEvent } from 'react';
import { FilePlus2 } from 'lucide-react';
import {
  Button, DataTable, EmptyState, Field, Notice, Page, SearchInput, SlideOver, StatusBadge,
  date, inputCls, mad, matches, selectCls, tdCls, trCls, useConfirm, useTable, type Tone,
  toolbarControlCls,
} from '../components/ui';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import type { Contract, ContractStatus, ContractType, Employee } from '../types/sirh';

const statusMap: Record<ContractStatus, [string, Tone]> = {
  ACTIVE: ['Actif', 'ok'],
  PENDING: ['En attente', 'warn'],
  EXPIRED: ['Expiré', 'neutral'],
  TERMINATED: ['Clôturé', 'bad'],
};

const typeLabels: Record<ContractType, string> = {
  CDI: 'CDI',
  CDD: 'CDD',
  ANAPEC: 'ANAPEC',
  STAGE: 'Stage',
  FREELANCE: 'Freelance',
};

export default function ContractsPage() {
  const { hasAnyRole } = useAuth();
  const canManage = hasAnyRole('ROLE_ADMIN', 'ROLE_HR_DIRECTOR', 'ROLE_HR_MANAGER');

  const [contracts, setContracts] = useState<Contract[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [error, setError] = useState('');

  const [employeeId, setEmployeeId] = useState('');
  const [contractType, setContractType] = useState<ContractType>('CDI');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState('');
  const [baseSalary, setBaseSalary] = useState('12000');
  const [workingHours, setWorkingHours] = useState('44');
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<ContractStatus | ''>('');
  const [loading, setLoading] = useState(true);
  const confirm = useConfirm();

  const loadData = async () => {
    try {
      const res = await api.get<Contract[]>('/contracts');
      setContracts(res.data);
    } catch {
      const res = await api.get<Contract[]>('/contracts/me').catch(() => ({ data: [] as Contract[] }));
      setContracts(res.data);
    } finally {
      setLoading(false);
    }

    if (canManage) {
      const empRes = await api.get<Employee[]>('/employees');
      setEmployees(empRes.data);
      if (empRes.data.length > 0 && !employeeId) {
        setEmployeeId(String(empRes.data[0].id));
      }
    }
  };

  const openCreate = () => {
    setError('');
    setOpen(true);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/contracts', {
        employeeId: Number(employeeId),
        contractType,
        startDate,
        endDate: endDate || null,
        baseSalary: Number(baseSalary),
        workingHoursPerWeek: Number(workingHours),
      });
      setEndDate('');
      setOpen(false);
      await loadData();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Impossible de créer le contrat.');
    }
  };

  const handleStatusChange = async (c: Contract, status: ContractStatus) => {
    const ok = await confirm({
      title: `Clôturer le contrat ${c.contractType} de ${c.employeeFullName} ?`,
      body: "Le contrat passe au statut « Clôturé ». Il ne sera plus utilisé pour calculer la paie.",
      confirmLabel: 'Clôturer le contrat',
    });
    if (!ok) return;
    const id = c.id;
    try {
      await api.patch(`/contracts/${id}/status?status=${status}`);
      await loadData();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erreur lors de la mise à jour du statut.');
    }
  };

  const shown = contracts.filter(
    (c) => (!statusFilter || c.status === statusFilter) && matches(query, c.employeeFullName, c.employeeMatricule, c.contractType)
  );
  const table = useTable(
    shown,
    {
      employee: (c) => c.employeeFullName,
      type: (c) => typeLabels[c.contractType] ?? c.contractType,
      start: (c) => c.startDate,
      hours: (c) => Number(c.workingHoursPerWeek),
      salary: (c) => Number(c.baseSalary),
      status: (c) => statusMap[c.status]?.[0],
    },
    { key: 'employee', dir: 'asc' }
  );

  return (
    <Page
      title="Contrats"
      description="Les contrats de travail et le salaire de base utilisé pour la paie. Un nouveau contrat actif remplace le précédent."
      actions={
        canManage && (
          <Button icon={FilePlus2} onClick={openCreate} disabled={employees.length === 0}>
            Créer un contrat
          </Button>
        )
      }
    >
      {error && !open && <Notice tone="error" onClose={() => setError('')}>{error}</Notice>}

      <DataTable
        toolbar={
          <>
            <SearchInput value={query} onChange={setQuery} placeholder="Employé ou matricule" label="Rechercher un contrat" />
            <select
              aria-label="Filtrer par statut"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as ContractStatus | '')}
              className={toolbarControlCls}
            >
              <option value="">Tous les statuts</option>
              {(Object.keys(statusMap) as ContractStatus[]).map((st) => (
                <option key={st} value={st}>{statusMap[st][0]}</option>
              ))}
            </select>
          </>
        }
        table={table}
        columns={[
          { label: 'Employé', sort: 'employee' },
          { label: 'Type', sort: 'type' },
          { label: 'Période', sort: 'start' },
          { label: 'Horaire', sort: 'hours' },
          { label: 'Salaire de base', align: 'right', sort: 'salary' },
          { label: 'Statut', sort: 'status' },
          ...(canManage ? [{ label: 'Actions', align: 'right' as const }] : []),
        ]}
        loading={loading}
        empty={
          contracts.length === 0 ? (
            <EmptyState
              title="Aucun contrat"
              body={canManage ? 'Créez un contrat pour que l\'employé apparaisse dans la paie.' : 'Aucun contrat enregistré pour vous.'}
              action={canManage && employees.length > 0 && <Button variant="secondary" icon={FilePlus2} onClick={openCreate}>Créer un contrat</Button>}
            />
          ) : (
            <EmptyState
              title="Aucun contrat ne correspond"
              body="Modifiez la recherche ou le filtre de statut."
              action={<Button variant="secondary" onClick={() => { setQuery(''); setStatusFilter(''); }}>Effacer les filtres</Button>}
            />
          )
        }
      >
        {table.rows.map((c) => (
          <tr key={c.id} className={trCls}>
            <td className={tdCls}>
              <div className="font-medium text-slate-900">{c.employeeFullName}</div>
              <div className="text-xs font-mono text-slate-500">{c.employeeMatricule}</div>
            </td>
            <td className={`${tdCls} text-slate-700`}>{typeLabels[c.contractType] ?? c.contractType}</td>
            <td className={`${tdCls} text-slate-600 whitespace-nowrap`}>
              {date(c.startDate)} – {c.endDate ? date(c.endDate) : 'sans fin'}
            </td>
            <td className={`${tdCls} text-slate-600 whitespace-nowrap`}>{c.workingHoursPerWeek} h/sem.</td>
            <td className={`${tdCls} text-right text-slate-900 tabular-nums whitespace-nowrap`}>{mad(c.baseSalary)}</td>
            <td className={tdCls}><StatusBadge status={c.status} map={statusMap} /></td>
            {canManage && (
              <td className={`${tdCls} text-right`}>
                {c.status === 'ACTIVE' && (
                  <Button size="sm" variant="danger-ghost" onClick={() => handleStatusChange(c, 'TERMINATED')}>
                    Clôturer
                  </Button>
                )}
              </td>
            )}
          </tr>
        ))}
      </DataTable>

      <SlideOver
        open={open}
        title="Nouveau contrat"
        description="Le contrat actif précédent de l'employé est désactivé automatiquement."
        onClose={() => setOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>Annuler</Button>
            <Button type="submit" form="contract-form">Créer le contrat</Button>
          </>
        }
      >
        <form id="contract-form" onSubmit={handleCreate} className="space-y-5">
          {error && <Notice tone="error">{error}</Notice>}
          <Field label="Employé" required>
            <select required value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} className={selectCls}>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>{emp.matricule} — {emp.firstName} {emp.lastName}</option>
              ))}
            </select>
          </Field>
          <Field label="Type de contrat" required>
            <select value={contractType} onChange={(e) => setContractType(e.target.value as ContractType)} className={selectCls}>
              {(Object.keys(typeLabels) as ContractType[]).map((t) => (
                <option key={t} value={t}>{typeLabels[t]}</option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Début" required>
              <input type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Fin" hint={contractType === 'CDI' ? 'Laisser vide pour un CDI.' : undefined}>
              <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Salaire de base (MAD)" required>
              <input type="number" step="0.01" required value={baseSalary} onChange={(e) => setBaseSalary(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Heures par semaine" required>
              <input type="number" min={1} max={60} required value={workingHours} onChange={(e) => setWorkingHours(e.target.value)} className={inputCls} />
            </Field>
          </div>
        </form>
      </SlideOver>
    </Page>
  );
}
