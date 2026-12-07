import { useEffect, useState, type FormEvent } from 'react';
import { CalendarPlus, Check, X, CheckCircle2 } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import type { Employee, LeaveBalance, LeaveRequestItem, LeaveStatus, LeaveType } from '../types/sirh';

const leaveBadge: Record<LeaveStatus, string> = {
  PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
  APPROVED_BY_MANAGER: 'bg-sky-50 text-sky-700 border-sky-200',
  APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  REJECTED: 'bg-rose-50 text-rose-700 border-rose-200',
  CANCELLED: 'bg-slate-100 text-slate-600 border-slate-200',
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
      setError('Impossible de charger les données de congés.');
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
      setSuccess('Demande de congé enregistrée avec succès.');
      await loadData();
    } catch (err: any) {
      setError(
        err.response?.data?.message ||
          err.response?.data?.error ||
          'Erreur lors de la demande de congé.'
      );
    }
  };

  const handleDecision = async (id: number, endpoint: 'manager-review' | 'hr-approve', approved: boolean) => {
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

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Congés & Absences</h2>
        <p className="text-sm text-slate-500 mt-1">Soldes annuels, dépôt de demandes et circuit d'approbation</p>
      </div>

      {error && <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-700">{error}</div>}
      {success && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-700 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{success}</span>
        </div>
      )}

      {/* Soldes annuels */}
      {balances.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {balances.map((b) => (
            <div key={b.id} className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <p className="text-xs font-semibold text-indigo-600 uppercase">{b.leaveTypeName}</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">{b.remainingDays} j</p>
              <p className="text-xs text-slate-500 mt-1">
                Utilisés : {b.usedDays} j / Alloués : {b.allocatedDays} j
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Formulaire de demande */}
      <form onSubmit={handleSubmit} className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex items-center gap-2 font-semibold text-slate-900">
          <CalendarPlus className="w-5 h-5 text-indigo-600" />
          <h3>Nouvelle demande de congé</h3>
        </div>
        <div className={`grid grid-cols-1 ${(isManager || isHr) ? 'md:grid-cols-6' : 'md:grid-cols-5'} gap-4`}>
          {(isManager || isHr) && (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Employé *</label>
              <select
                required
                value={selectedEmployeeId}
                onChange={(e) => setSelectedEmployeeId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
              >
                {employees.length === 0 && <option value="">Aucun employé créé</option>}
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.matricule} — {emp.firstName} {emp.lastName}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Type de congé *</label>
            <select
              value={leaveTypeId}
              onChange={(e) => setLeaveTypeId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
            >
              {types.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Du *</label>
            <input
              type="date"
              required
              value={startDate}
              onChange={(e) => handleStartDateChange(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Au *</label>
            <input
              type="date"
              required
              value={endDate}
              onChange={(e) => handleEndDateChange(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1" title="Jours ouvrables, dimanche exclu">Jours ouvrables *</label>
            <input
              type="number"
              step="0.5"
              min="0.5"
              required
              value={totalDays}
              onChange={(e) => setTotalDays(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Motif</label>
            <input
              placeholder="Optionnel..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-lg cursor-pointer"
          >
            Soumettre la demande
          </button>
        </div>
      </form>

      {/* Liste des demandes */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
            <tr>
              <th className="px-6 py-3 font-medium">Employé</th>
              <th className="px-6 py-3 font-medium">Type</th>
              <th className="px-6 py-3 font-medium">Période</th>
              <th className="px-6 py-3 font-medium">Jours</th>
              <th className="px-6 py-3 font-medium">Statut</th>
              {(isManager || isHr) && <th className="px-6 py-3 font-medium text-right">Validation</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {requests.map((r) => (
              <tr key={r.id} className="hover:bg-slate-50">
                <td className="px-6 py-3.5 font-medium text-slate-900">{r.employeeFullName}</td>
                <td className="px-6 py-3.5 text-slate-700">{r.leaveTypeName}</td>
                <td className="px-6 py-3.5 text-slate-600">
                  {r.startDate} → {r.endDate}
                </td>
                <td className="px-6 py-3.5 font-semibold text-slate-900">{r.totalDays} j</td>
                <td className="px-6 py-3.5">
                  <span className={`px-2.5 py-0.5 text-xs font-semibold rounded-full border ${leaveBadge[r.status]}`}>
                    {r.status}
                  </span>
                </td>
                {(isManager || isHr) && (
                  <td className="px-6 py-3.5 text-right space-x-2">
                    {r.status === 'PENDING' && isManager && (
                      <>
                        <button
                          onClick={() => handleDecision(r.id, 'manager-review', true)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-sky-600 text-white rounded-md cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" /> Avis Mgr
                        </button>
                        <button
                          onClick={() => handleDecision(r.id, 'manager-review', false)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-rose-600 text-white rounded-md cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" /> Refuser
                        </button>
                      </>
                    )}
                    {(r.status === 'PENDING' || r.status === 'APPROVED_BY_MANAGER') && isHr && (
                      <button
                        onClick={() => handleDecision(r.id, 'hr-approve', true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-emerald-600 text-white rounded-md cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" /> Valider RH
                      </button>
                    )}
                  </td>
                )}
              </tr>
            ))}
            {requests.length === 0 && (
              <tr>
                <td colSpan={(isManager || isHr) ? 6 : 5} className="px-6 py-6 text-center text-slate-400">
                  Aucune demande de congé enregistrée.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}