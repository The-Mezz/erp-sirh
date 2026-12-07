import { useEffect, useState, type FormEvent } from 'react';
import { ChevronLeft, ChevronRight, ClipboardEdit, Home, LogIn, LogOut, Pencil } from 'lucide-react';
import {
  Button, DataTable, EmptyState, Field, IconButton, Notice, Page, Panel, SlideOver, StatusBadge,
  date, inputCls, selectCls, tdCls, trCls, useTable, type Tone,
  toolbarControlCls,
} from '../components/ui';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import type { Attendance, AttendanceStatus, Employee } from '../types/sirh';

const statusLabels: Record<AttendanceStatus, string> = {
  PRESENT: 'Présent',
  LATE: 'En retard',
  REMOTE: 'Télétravail',
  ON_LEAVE: 'En congé',
  ABSENT: 'Absent',
};

const statusMap: Record<AttendanceStatus, [string, Tone]> = {
  PRESENT: ['Présent', 'ok'],
  LATE: ['En retard', 'warn'],
  REMOTE: ['Télétravail', 'accent'],
  ON_LEAVE: ['En congé', 'alt'],
  ABSENT: ['Absent', 'bad'],
};

const shiftDay = (d: string, n: number) => {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};
const hhmm = (t?: string | null) => (t ? t.slice(0, 5) : '—');

export default function AttendancesPage() {
  const { user, hasAnyRole } = useAuth();
  const canViewAll = hasAnyRole('ROLE_ADMIN', 'ROLE_HR_DIRECTOR', 'ROLE_HR_MANAGER', 'ROLE_MANAGER');
  const canRecordManual = hasAnyRole('ROLE_ADMIN', 'ROLE_HR_DIRECTOR', 'ROLE_HR_MANAGER');

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');
  const [records, setRecords] = useState<Attendance[]>([]);
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().slice(0, 10));
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);

  // Saisie / correction manuelle RH
  const [showManual, setShowManual] = useState(false);
  const emptyManual = () => ({
    employeeId: selectedEmployeeId || '',
    workDate: selectedDate,
    checkIn: '09:00',
    checkOut: '17:00',
    status: 'PRESENT' as AttendanceStatus,
    note: '',
  });
  const [manual, setManual] = useState(emptyManual);
  const table = useTable(
    records,
    {
      employee: (a) => a.employeeFullName,
      date: (a) => a.workDate,
      in: (a) => a.checkIn,
      out: (a) => a.checkOut,
      hours: (a) => Number(a.workedHours),
      status: (a) => statusMap[a.status]?.[0],
    },
    canViewAll ? { key: 'employee', dir: 'asc' } : { key: 'date', dir: 'desc' }
  );

  const loadData = async () => {
    try {
      if (canViewAll) {
        const [res, empRes] = await Promise.all([
          api.get<Attendance[]>(`/attendances?date=${selectedDate}`),
          api.get<Employee[]>('/employees').catch(() => ({ data: [] as Employee[] })),
        ]);
        setRecords(res.data);
        setEmployees(empRes.data);
        if (empRes.data.length > 0 && !selectedEmployeeId) {
          const ownEmp = empRes.data.find((e) => e.workEmail === user?.email);
          setSelectedEmployeeId(String(ownEmp ? ownEmp.id : empRes.data[0].id));
        }
      } else {
        const res = await api.get<Attendance[]>('/attendances/me');
        setRecords(res.data);
      }
    } catch {
      setError('Impossible de charger les pointages.');
    }
  };

  useEffect(() => {
    setLoading(true);
    loadData().finally(() => setLoading(false));
  }, [selectedDate]);

  const openManual = (record?: Attendance) => {
    setError('');
    setMessage('');
    setManual(
      record
        ? {
            employeeId: String(record.employeeId),
            workDate: record.workDate,
            checkIn: record.checkIn ? record.checkIn.slice(0, 5) : '',
            checkOut: record.checkOut ? record.checkOut.slice(0, 5) : '',
            status: record.status,
            note: record.note ?? '',
          }
        : emptyManual()
    );
    setShowManual(true);
  };

  const handleManualSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    if (manual.checkIn && manual.checkOut && manual.checkOut <= manual.checkIn) {
      setError('L’heure de sortie doit être postérieure à l’heure d’entrée.');
      return;
    }
    const noTimes = manual.status === 'ABSENT' || manual.status === 'ON_LEAVE';
    try {
      await api.post('/attendances/manual', {
        employeeId: Number(manual.employeeId),
        workDate: manual.workDate,
        checkIn: noTimes || !manual.checkIn ? null : manual.checkIn,
        checkOut: noTimes || !manual.checkOut ? null : manual.checkOut,
        status: manual.status,
        note: manual.note || null,
      });
      setShowManual(false);
      setMessage('Pointage enregistré manuellement.');
      if (manual.workDate !== selectedDate) {
        setSelectedDate(manual.workDate);
      } else {
        await loadData();
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erreur lors de la saisie manuelle.');
    }
  };

  const handleCheckIn = async (remote = false) => {
    setError('');
    setMessage('');
    try {
      const payload: Record<string, unknown> = remote ? { status: 'REMOTE', note: 'Télétravail' } : {};
      if (canViewAll && selectedEmployeeId) {
        payload.employeeId = Number(selectedEmployeeId);
      }
      await api.post('/attendances/check-in', payload);
      setMessage(remote ? 'Pointage télétravail enregistré.' : 'Pointage d’entrée enregistré.');
      await loadData();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erreur lors du pointage d’entrée.');
    }
  };

  const handleCheckOut = async () => {
    setError('');
    setMessage('');
    try {
      const payload: Record<string, unknown> = {};
      if (canViewAll && selectedEmployeeId) {
        payload.employeeId = Number(selectedEmployeeId);
      }
      await api.post('/attendances/check-out', payload);
      setMessage('Pointage de sortie enregistré.');
      await loadData();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erreur lors du pointage de sortie.');
    }
  };

  const todayStr = new Date().toISOString().slice(0, 10);
  const currentEmpRecord = records.find(
    (r) =>
      r.workDate === todayStr &&
      (!canViewAll || !selectedEmployeeId || String(r.employeeId) === selectedEmployeeId)
  );
  const hasCheckedInToday = Boolean(currentEmpRecord?.checkIn);
  const hasCheckedOutToday = Boolean(currentEmpRecord?.checkOut);

  const selectedEmp = employees.find((e) => String(e.id) === selectedEmployeeId);
  const who = canViewAll ? (selectedEmp ? `${selectedEmp.firstName} ${selectedEmp.lastName}` : 'l\'employé') : 'vous';
  const statusLine = hasCheckedOutToday
    ? `Journée terminée : entrée ${hhmm(currentEmpRecord?.checkIn)}, sortie ${hhmm(currentEmpRecord?.checkOut)}.`
    : hasCheckedInToday
      ? `Entrée pointée à ${hhmm(currentEmpRecord?.checkIn)}. Pensez à pointer la sortie.`
      : `Aucun pointage aujourd'hui pour ${who}.`;
  const noEmployee = canViewAll && employees.length === 0;

  return (
    <Page
      title="Présences"
      description="Le pointage quotidien et les heures travaillées. Les heures sont calculées à la sortie."
      actions={canRecordManual && <Button variant="secondary" icon={ClipboardEdit} onClick={() => openManual()}>Saisir un pointage</Button>}
    >
      {error && !showManual && <Notice tone="error" onClose={() => setError('')}>{error}</Notice>}
      {message && <Notice tone="success" onClose={() => setMessage('')}>{message}</Notice>}

      <Panel>
        <div className="flex flex-wrap items-end gap-4">
          {canViewAll && (
            <Field label="Employé" className="w-full sm:w-72">
              <select value={selectedEmployeeId} onChange={(e) => setSelectedEmployeeId(e.target.value)} className={selectCls}>
                {employees.length === 0 && <option value="">Aucun employé créé</option>}
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>{emp.matricule} — {emp.firstName} {emp.lastName}</option>
                ))}
              </select>
            </Field>
          )}
          <div className="flex flex-wrap gap-2">
            <Button icon={LogIn} onClick={() => handleCheckIn(false)} disabled={hasCheckedInToday || noEmployee}>
              Pointer l'entrée
            </Button>
            <Button variant="secondary" icon={Home} onClick={() => handleCheckIn(true)} disabled={hasCheckedInToday || noEmployee}>
              Pointer en télétravail
            </Button>
            <Button variant="secondary" icon={LogOut} onClick={handleCheckOut} disabled={!hasCheckedInToday || hasCheckedOutToday || noEmployee}>
              Pointer la sortie
            </Button>
          </div>
        </div>
        <p className="text-sm text-slate-500 mt-4">{statusLine}</p>
      </Panel>

      <DataTable
        toolbar={
          canViewAll ? (
            <div className="flex items-center gap-2">
              <IconButton icon={ChevronLeft} label="Jour précédent" onClick={() => setSelectedDate(shiftDay(selectedDate, -1))} />
              <input
                type="date"
                aria-label="Date affichée"
                value={selectedDate}
                onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                className={toolbarControlCls}
              />
              <IconButton icon={ChevronRight} label="Jour suivant" onClick={() => setSelectedDate(shiftDay(selectedDate, 1))} />
              {selectedDate !== todayStr && (
                <Button size="sm" variant="ghost" onClick={() => setSelectedDate(todayStr)}>Revenir à aujourd'hui</Button>
              )}
            </div>
          ) : undefined
        }
        columns={[
          { label: 'Employé', sort: 'employee' },
          { label: 'Date', sort: 'date' },
          { label: 'Entrée', sort: 'in' },
          { label: 'Sortie', sort: 'out' },
          { label: 'Heures', align: 'right', sort: 'hours' },
          { label: 'Statut', sort: 'status' },
          ...(canRecordManual ? [{ label: 'Corriger', align: 'right' as const, className: 'w-20' }] : []),
        ]}
        loading={loading}
        table={table}
        empty={
          <EmptyState
            title={`Aucun pointage le ${date(selectedDate)}`}
            body="Les entrées et sorties pointées ce jour-là apparaîtront ici, avec les heures travaillées."
            action={canRecordManual && <Button variant="secondary" icon={ClipboardEdit} onClick={() => openManual()}>Saisir un pointage</Button>}
          />
        }
      >
        {table.rows.map((a) => (
          <tr key={a.id} className={trCls}>
            <td className={`${tdCls} font-medium text-slate-900 whitespace-nowrap`}>{a.employeeFullName}</td>
            <td className={`${tdCls} text-slate-600 whitespace-nowrap`}>{date(a.workDate)}</td>
            <td className={`${tdCls} text-slate-700 tabular-nums`}>{hhmm(a.checkIn)}</td>
            <td className={`${tdCls} text-slate-700 tabular-nums`}>{hhmm(a.checkOut)}</td>
            <td className={`${tdCls} text-right text-slate-900 tabular-nums`}>{a.workedHours} h</td>
            <td className={tdCls}>
              <StatusBadge status={a.status} map={statusMap} />
              {a.note && <div className="text-xs text-slate-500 mt-1">{a.note}</div>}
            </td>
            {canRecordManual && (
              <td className={`${tdCls} text-right`}>
                <IconButton icon={Pencil} label={`Corriger le pointage de ${a.employeeFullName}`} onClick={() => openManual(a)} />
              </td>
            )}
          </tr>
        ))}
      </DataTable>

      <SlideOver
        open={showManual && canRecordManual}
        title="Saisie manuelle"
        description="Crée ou corrige le pointage d'un employé pour une date."
        onClose={() => setShowManual(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowManual(false)}>Annuler</Button>
            <Button type="submit" form="manual-form">Enregistrer le pointage</Button>
          </>
        }
      >
        <form id="manual-form" onSubmit={handleManualSubmit} className="space-y-5">
          {error && <Notice tone="error">{error}</Notice>}
          <Field label="Employé" required>
            <select required value={manual.employeeId} onChange={(e) => setManual({ ...manual, employeeId: e.target.value })} className={selectCls}>
              <option value="">Choisir un employé</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>{emp.matricule} — {emp.firstName} {emp.lastName}</option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Date" required>
              <input type="date" required value={manual.workDate} onChange={(e) => setManual({ ...manual, workDate: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Statut">
              <select value={manual.status} onChange={(e) => setManual({ ...manual, status: e.target.value as AttendanceStatus })} className={selectCls}>
                {(Object.keys(statusLabels) as AttendanceStatus[]).map((st) => (
                  <option key={st} value={st}>{statusLabels[st]}</option>
                ))}
              </select>
            </Field>
            {manual.status !== 'ABSENT' && manual.status !== 'ON_LEAVE' && (
              <>
                <Field label="Entrée">
                  <input type="time" value={manual.checkIn} onChange={(e) => setManual({ ...manual, checkIn: e.target.value })} className={inputCls} />
                </Field>
                <Field label="Sortie">
                  <input type="time" value={manual.checkOut} onChange={(e) => setManual({ ...manual, checkOut: e.target.value })} className={inputCls} />
                </Field>
              </>
            )}
          </div>
          <Field label="Note">
            <input placeholder="Motif de la correction" value={manual.note} onChange={(e) => setManual({ ...manual, note: e.target.value })} className={inputCls} />
          </Field>
        </form>
      </SlideOver>
    </Page>
  );
}
