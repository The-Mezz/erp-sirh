import { useEffect, useState, type FormEvent } from 'react';
import { Calculator, FileDown } from 'lucide-react';
import {
  Button, DataTable, EmptyState, Field, IconButton, Notice, Page, SearchInput, SlideOver, StatusBadge, Tabs,
  RowLink, inputCls, mad, matches, selectCls, tdCls, trCls, useConfirm, useTable, type Tone,
} from '../components/ui';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import type { Employee, Payslip, PayslipStatus } from '../types/sirh';

const statusMap: Record<PayslipStatus, [string, Tone]> = {
  DRAFT: ['Brouillon', 'warn'],
  VALIDATED: ['Validé', 'accent'],
  PAID: ['Payé', 'ok'],
};

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const period = (m: number, y: number) => `${MONTHS[m - 1]} ${y}`;
const money = (v: number | string) =>
  Number(v).toLocaleString('fr-MA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function PayrollPage() {
  const { hasAnyRole } = useAuth();
  const canManage = hasAnyRole('ROLE_ADMIN', 'ROLE_HR_DIRECTOR', 'ROLE_PAYROLL_MANAGER');

  const [payslips, setPayslips] = useState<Payslip[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [error, setError] = useState('');

  const now = new Date();
  const [employeeId, setEmployeeId] = useState('');
  const [periodMonth, setPeriodMonth] = useState(String(now.getMonth() + 1));
  const [periodYear, setPeriodYear] = useState(String(now.getFullYear()));
  const [bonuses, setBonuses] = useState('0');
  const [overtimePay, setOvertimePay] = useState('0');
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState<Payslip | null>(null);
  const [tab, setTab] = useState<PayslipStatus | 'ALL'>('ALL');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const confirm = useConfirm();

  const loadData = async () => {
    try {
      const res = await api.get<Payslip[]>('/payslips');
      setPayslips(res.data);
    } catch {
      const res = await api.get<Payslip[]>('/payslips/me').catch(() => ({ data: [] as Payslip[] }));
      setPayslips(res.data);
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

  useEffect(() => {
    loadData();
  }, []);

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/payslips/generate', {
        employeeId: Number(employeeId),
        periodMonth: Number(periodMonth),
        periodYear: Number(periodYear),
        bonuses: Number(bonuses),
        overtimePay: Number(overtimePay),
      });
      setOpen(false);
      await loadData();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erreur lors du calcul du bulletin.');
    }
  };

  const [downloadingId, setDownloadingId] = useState<number | null>(null);

  const handleDownloadPdf = async (p: Payslip) => {
    setError('');
    setDownloadingId(p.id);
    try {
      const res = await api.get<Blob>(`/payslips/${p.id}/pdf`, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = `bulletin-paie-${p.employeeMatricule}-${String(p.periodMonth).padStart(2, '0')}-${p.periodYear}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch {
      setError('Impossible de télécharger le bulletin PDF.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleStatus = async (p: Payslip, status: PayslipStatus) => {
    if (status === 'PAID') {
      const ok = await confirm({
        title: `Marquer payé le bulletin de ${p.employeeFullName} (${period(p.periodMonth, p.periodYear)}) ?`,
        body: `Net à payer : ${mad(p.netSalary)}. Un bulletin payé est verrouillé et ne peut plus changer de statut.`,
        confirmLabel: 'Marquer payé',
        destructive: false,
      });
      if (!ok) return;
    }
    const id = p.id;
    setError('');
    try {
      await api.patch(`/payslips/${id}/status?status=${status}`);
      setDetail(null);
      await loadData();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erreur de mise à jour.');
    }
  };

  const openGenerate = () => {
    setError('');
    setOpen(true);
  };

  const count = (st: PayslipStatus) => payslips.filter((p) => p.status === st).length;
  const shown = payslips.filter(
    (p) => (tab === 'ALL' || p.status === tab) && matches(query, p.employeeFullName, p.employeeMatricule, period(p.periodMonth, p.periodYear))
  );
  const deductions = (p: Payslip) =>
    Number(p.cnssDeduction) + Number(p.amoDeduction) + Number(p.irTaxDeduction) + Number(p.otherDeductions ?? 0);
  const table = useTable(
    shown,
    {
      employee: (p) => p.employeeFullName,
      period: (p) => p.periodYear * 100 + p.periodMonth,
      gross: (p) => Number(p.grossSalary),
      deductions,
      net: (p) => Number(p.netSalary),
      status: (p) => statusMap[p.status]?.[0],
    },
    { key: 'period', dir: 'desc' }
  );
  const totalNet = shown.reduce((sum, p) => sum + Number(p.netSalary), 0);

  const workflow = (p: Payslip) =>
    canManage && (
      <>
        {p.status === 'DRAFT' && <Button size="sm" variant="secondary" onClick={() => handleStatus(p, 'VALIDATED')}>Valider</Button>}
        {p.status === 'VALIDATED' && <Button size="sm" variant="secondary" onClick={() => handleStatus(p, 'PAID')}>Marquer payé</Button>}
      </>
    );

  return (
    <Page
      title="Paie & Bulletins"
      description="Calcul du brut au net selon les règles marocaines (CNSS, AMO, IR). Un bulletin passe de brouillon à validé puis payé."
      actions={
        canManage && (
          <Button icon={Calculator} onClick={openGenerate} disabled={employees.length === 0}>
            Générer un bulletin
          </Button>
        )
      }
    >
      {error && !open && <Notice tone="error" onClose={() => setError('')}>{error}</Notice>}

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'ALL', label: 'Tous', count: payslips.length },
          { value: 'DRAFT', label: 'Brouillons', count: count('DRAFT') },
          { value: 'VALIDATED', label: 'Validés', count: count('VALIDATED') },
          { value: 'PAID', label: 'Payés', count: count('PAID') },
        ]}
      />

      <DataTable
        toolbar={<SearchInput value={query} onChange={setQuery} placeholder="Employé, matricule ou mois" label="Rechercher un bulletin" />}
        columns={[
          { label: 'Employé', sort: 'employee' },
          { label: 'Période', sort: 'period' },
          { label: 'Brut', align: 'right', sort: 'gross' },
          { label: 'Retenues', align: 'right', sort: 'deductions' },
          { label: 'Net à payer', align: 'right', sort: 'net' },
          { label: 'Statut', sort: 'status' },
          { label: 'Actions', align: 'right' },
        ]}
        loading={loading}
        table={table}
        empty={
          payslips.length === 0 ? (
            <EmptyState
              title="Aucun bulletin"
              body={canManage ? 'Générez un bulletin pour un employé qui a un contrat actif.' : 'Vos bulletins apparaîtront ici chaque mois.'}
              action={canManage && employees.length > 0 && <Button variant="secondary" icon={Calculator} onClick={openGenerate}>Générer un bulletin</Button>}
            />
          ) : (
            <EmptyState
              title="Aucun bulletin ne correspond"
              body="Changez d'onglet ou de recherche."
              action={<Button variant="secondary" onClick={() => { setQuery(''); setTab('ALL'); }}>Effacer les filtres</Button>}
            />
          )
        }
        footer={
          shown.length > 0 && (
            <div className="text-right">
              Total net {query || tab !== 'ALL' ? 'filtré' : ''}
              <span className="text-slate-900 font-medium tabular-nums ml-2">{mad(totalNet)}</span>
            </div>
          )
        }
      >
        {table.rows.map((p) => (
          <tr key={p.id} className={`${trCls} cursor-pointer`} onClick={() => setDetail(p)}>
            <td className={tdCls}>
              <span className="whitespace-nowrap"><RowLink onClick={() => setDetail(p)}>{p.employeeFullName}</RowLink></span>
              <div className="text-xs font-mono text-slate-500">{p.employeeMatricule}</div>
            </td>
            <td className={`${tdCls} text-slate-700 whitespace-nowrap capitalize`}>{period(p.periodMonth, p.periodYear)}</td>
            <td className={`${tdCls} text-right text-slate-700 tabular-nums whitespace-nowrap`}>{money(p.grossSalary)}</td>
            <td className={`${tdCls} text-right text-slate-500 tabular-nums whitespace-nowrap`}>
              −{money(deductions(p))}
            </td>
            <td className={`${tdCls} text-right text-slate-900 font-medium tabular-nums whitespace-nowrap`}>{mad(p.netSalary)}</td>
            <td className={tdCls}><StatusBadge status={p.status} map={statusMap} /></td>
            <td className={`${tdCls} text-right whitespace-nowrap`} onClick={(e) => e.stopPropagation()}>
              <div className="inline-flex items-center gap-2">
                {workflow(p)}
                <IconButton
                  icon={FileDown}
                  label={downloadingId === p.id ? 'Téléchargement…' : `Télécharger le PDF de ${p.employeeFullName}`}
                  onClick={() => handleDownloadPdf(p)}
                  disabled={downloadingId === p.id}
                />
              </div>
            </td>
          </tr>
        ))}
      </DataTable>

      <SlideOver
        open={!!detail}
        title={detail ? detail.employeeFullName : ''}
        description={detail ? `Bulletin de ${period(detail.periodMonth, detail.periodYear)} · ${detail.employeeMatricule}` : undefined}
        onClose={() => setDetail(null)}
        footer={
          detail && (
            <>
              {workflow(detail)}
              <Button icon={FileDown} onClick={() => handleDownloadPdf(detail)} disabled={downloadingId === detail.id}>
                Télécharger le PDF
              </Button>
            </>
          )
        }
      >
        {detail && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <StatusBadge status={detail.status} map={statusMap} />
              {detail.paymentDate && <span className="text-sm text-slate-500">Payé le {new Date(detail.paymentDate).toLocaleDateString('fr-FR')}</span>}
            </div>
            <div>
              <p className="text-sm text-slate-500">Net à payer</p>
              <p className="text-3xl font-semibold text-slate-900 tabular-nums mt-1">{mad(detail.netSalary)}</p>
            </div>
            <dl className="rounded-lg border border-slate-200 divide-y divide-slate-200 text-sm">
              {[
                ['Salaire de base', detail.baseSalary, false],
                ['Primes', detail.bonuses, false],
                ['Heures supplémentaires', detail.overtimePay, false],
                ['Salaire brut', detail.grossSalary, 'total'],
                ['CNSS (4,48 %)', detail.cnssDeduction, true],
                ['AMO (2,26 %)', detail.amoDeduction, true],
                ['Impôt sur le revenu', detail.irTaxDeduction, true],
                ['Autres retenues', detail.otherDeductions ?? 0, true],
              ].map(([label, value, kind]) => (
                <div key={label as string} className={`flex justify-between px-4 py-2.5 ${kind === 'total' ? 'bg-slate-50 font-medium text-slate-900' : 'text-slate-700'}`}>
                  <dt>{label as string}</dt>
                  <dd className="tabular-nums">{kind === true ? '−' : ''}{money(value as number)}</dd>
                </div>
              ))}
              <div className="flex justify-between px-4 py-3 font-semibold text-slate-900">
                <dt>Net à payer</dt>
                <dd className="tabular-nums">{money(detail.netSalary)}</dd>
              </div>
            </dl>
          </div>
        )}
      </SlideOver>

      <SlideOver
        open={open}
        title="Générer un bulletin"
        description="Le salaire de base vient du contrat actif de l'employé."
        onClose={() => setOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>Annuler</Button>
            <Button type="submit" form="payslip-form">Calculer le bulletin</Button>
          </>
        }
      >
        <form id="payslip-form" onSubmit={handleGenerate} className="space-y-5">
          {error && <Notice tone="error">{error}</Notice>}
          <Field label="Employé" required>
            <select value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} className={selectCls}>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>{emp.matricule} — {emp.firstName} {emp.lastName}</option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Mois" required>
              <select value={periodMonth} onChange={(e) => setPeriodMonth(e.target.value)} className={`${selectCls} capitalize`}>
                {MONTHS.map((m, i) => (
                  <option key={m} value={i + 1}>{m}</option>
                ))}
              </select>
            </Field>
            <Field label="Année" required>
              <input type="number" required value={periodYear} onChange={(e) => setPeriodYear(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Primes (MAD)">
              <input type="number" step="0.01" value={bonuses} onChange={(e) => setBonuses(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Heures sup. (MAD)">
              <input type="number" step="0.01" value={overtimePay} onChange={(e) => setOvertimePay(e.target.value)} className={inputCls} />
            </Field>
          </div>
        </form>
      </SlideOver>
    </Page>
  );
}
