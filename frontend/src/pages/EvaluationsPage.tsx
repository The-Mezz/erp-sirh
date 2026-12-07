import { useEffect, useState, type FormEvent } from 'react';
import { Award, CheckCircle2 } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import type { Employee, Evaluation } from '../types/sirh';
import {
  Button, DataTable, EmptyState, Field, Notice, Page, SearchInput, SlideOver, StatusBadge,
  RowLink, date, inputCls, matches, selectCls, tdCls, textareaCls, trCls, useTable, type Tone,
} from '../components/ui';

const statusMap: Record<Evaluation['status'], [string, Tone]> = {
  DRAFT: ['Brouillon', 'neutral'],
  SUBMITTED: ['À lire', 'warn'],
  ACKNOWLEDGED: ['Lue', 'ok'],
};

function Score({ value }: { value?: number }) {
  if (value == null) return <span className="text-slate-400">—</span>;
  return (
    <div className="flex items-center gap-3">
      <div className="w-20 h-1.5 rounded-full bg-slate-200 overflow-hidden" aria-hidden>
        <div className="h-full rounded-full bg-indigo-600" style={{ width: `${(value / 5) * 100}%` }} />
      </div>
      <span className="tabular-nums text-slate-900">{value.toFixed(1)}<span className="text-slate-400"> / 5</span></span>
    </div>
  );
}

export default function EvaluationsPage() {
  const { hasAnyRole } = useAuth();
  const canEvaluate = hasAnyRole('ROLE_ADMIN', 'ROLE_HR_DIRECTOR', 'ROLE_HR_MANAGER', 'ROLE_MANAGER');

  const [evaluations, setEvaluations] = useState<Evaluation[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [detail, setDetail] = useState<Evaluation | null>(null);
  const [loading, setLoading] = useState(true);

  const [employeeId, setEmployeeId] = useState('');
  const [reviewPeriod, setReviewPeriod] = useState(`S${new Date().getMonth() < 6 ? 1 : 2} ${new Date().getFullYear()}`);
  const [reviewDate, setReviewDate] = useState(new Date().toISOString().slice(0, 10));
  const [overallScore, setOverallScore] = useState('4');
  const [strengths, setStrengths] = useState('');

  const loadData = async () => {
    try {
      const res = await api.get<Evaluation[]>('/evaluations');
      setEvaluations(res.data);
    } catch {
      const res = await api.get<Evaluation[]>('/evaluations/me').catch(() => ({ data: [] as Evaluation[] }));
      setEvaluations(res.data);
    } finally {
      setLoading(false);
    }

    if (canEvaluate) {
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

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/evaluations', {
        employeeId: Number(employeeId),
        reviewPeriod,
        reviewDate,
        overallScore: Number(overallScore),
        strengths,
        status: 'SUBMITTED',
      });
      setStrengths('');
      setOpen(false);
      await loadData();
    } catch (err: any) {
      setError(err.response?.data?.message || "Impossible d'enregistrer l'évaluation.");
    }
  };

  const handleAcknowledge = async (id: number) => {
    setError('');
    try {
      await api.patch(`/evaluations/${id}/acknowledge`);
      setDetail(null);
      await loadData();
    } catch (err: any) {
      setError(err.response?.data?.message || "Impossible d'accuser réception.");
    }
  };

  const openCreate = () => {
    setError('');
    setOpen(true);
  };

  const shown = evaluations.filter((ev) => matches(query, ev.employeeFullName, ev.reviewPeriod, ev.evaluatorFullName));
  const table = useTable(
    shown,
    {
      employee: (ev) => ev.employeeFullName,
      period: (ev) => ev.reviewDate ?? ev.reviewPeriod,
      evaluator: (ev) => ev.evaluatorFullName,
      score: (ev) => ev.overallScore,
      status: (ev) => statusMap[ev.status]?.[0],
    },
    { key: 'period', dir: 'desc' }
  );

  return (
    <Page
      title="Évaluations"
      description="Les bilans de performance. Un manager évalue uniquement son équipe directe ; le collaborateur accuse réception."
      actions={
        canEvaluate && (
          <Button icon={Award} onClick={openCreate} disabled={employees.length === 0}>
            Créer une évaluation
          </Button>
        )
      }
    >
      {error && !open && <Notice tone="error" onClose={() => setError('')}>{error}</Notice>}

      <DataTable
        toolbar={<SearchInput value={query} onChange={setQuery} placeholder="Collaborateur ou période" label="Rechercher une évaluation" />}
        columns={[
          { label: 'Collaborateur', sort: 'employee' },
          { label: 'Période', sort: 'period' },
          { label: 'Évaluateur', sort: 'evaluator' },
          { label: 'Note', sort: 'score' },
          { label: 'Statut', sort: 'status' },
          { label: 'Actions', align: 'right' },
        ]}
        loading={loading}
        table={table}
        empty={
          query ? (
            <EmptyState
              title="Aucune évaluation ne correspond"
              body="Essayez un autre nom ou une autre période."
              action={<Button variant="secondary" onClick={() => setQuery('')}>Effacer la recherche</Button>}
            />
          ) : (
            <EmptyState
              title="Aucune évaluation"
              body={canEvaluate ? 'Un bilan écrit aide chaque collaborateur à savoir où il en est et sur quoi progresser.' : 'Vos évaluations apparaîtront ici après chaque bilan.'}
              action={canEvaluate && employees.length > 0 && <Button variant="secondary" icon={Award} onClick={openCreate}>Créer une évaluation</Button>}
            />
          )
        }
      >
        {table.rows.map((ev) => (
          <tr key={ev.id} className={`${trCls} cursor-pointer`} onClick={() => setDetail(ev)}>
            <td className={tdCls}><RowLink onClick={() => setDetail(ev)}>{ev.employeeFullName}</RowLink></td>
            <td className={`${tdCls} text-slate-600`}>{ev.reviewPeriod}</td>
            <td className={`${tdCls} text-slate-600`}>{ev.evaluatorFullName}</td>
            <td className={tdCls}><Score value={ev.overallScore} /></td>
            <td className={tdCls}><StatusBadge status={ev.status} map={statusMap} /></td>
            <td className={`${tdCls} text-right`} onClick={(e) => e.stopPropagation()}>
              {ev.status === 'SUBMITTED' && (
                <Button size="sm" variant="secondary" icon={CheckCircle2} onClick={() => handleAcknowledge(ev.id)}>
                  Accuser réception
                </Button>
              )}
            </td>
          </tr>
        ))}
      </DataTable>

      <SlideOver
        open={!!detail}
        title={detail ? `${detail.employeeFullName}, ${detail.reviewPeriod}` : ''}
        description={detail ? `Évaluée par ${detail.evaluatorFullName} le ${date(detail.reviewDate)}` : undefined}
        onClose={() => setDetail(null)}
        footer={
          detail?.status === 'SUBMITTED' && (
            <Button icon={CheckCircle2} onClick={() => handleAcknowledge(detail.id)}>Accuser réception</Button>
          )
        }
      >
        {detail && (
          <div className="space-y-6">
            <StatusBadge status={detail.status} map={statusMap} />
            <div>
              <p className="text-sm text-slate-500 mb-2">Note globale</p>
              <Score value={detail.overallScore} />
            </div>
            {[
              ['Objectifs atteints', detail.objectivesAchieved],
              ['Points forts', detail.strengths],
              ["Axes d'amélioration", detail.areasForImprovement],
            ].map(([label, text]) => (
              <div key={label}>
                <p className="text-sm font-medium text-slate-700">{label}</p>
                <p className="text-sm text-slate-600 mt-1 whitespace-pre-line">{text || '—'}</p>
              </div>
            ))}
          </div>
        )}
      </SlideOver>

      <SlideOver
        open={open}
        title="Nouvelle évaluation"
        description="Le collaborateur la verra dans son espace et pourra en accuser réception."
        onClose={() => setOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>Annuler</Button>
            <Button type="submit" form="eval-form">Envoyer l'évaluation</Button>
          </>
        }
      >
        <form id="eval-form" onSubmit={handleCreate} className="space-y-5">
          {error && <Notice tone="error">{error}</Notice>}
          <Field label="Collaborateur" required>
            <select value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} className={selectCls}>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>{emp.matricule} — {emp.firstName} {emp.lastName}</option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Période" required>
              <input required value={reviewPeriod} onChange={(e) => setReviewPeriod(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Date de l'entretien" required>
              <input type="date" required value={reviewDate} onChange={(e) => setReviewDate(e.target.value)} className={inputCls} />
            </Field>
          </div>
          <Field label={`Note globale : ${Number(overallScore).toFixed(1)} / 5`}>
            <input
              type="range"
              min="0"
              max="5"
              step="0.5"
              value={overallScore}
              onChange={(e) => setOverallScore(e.target.value)}
              className="w-full accent-[var(--a-600)]"
            />
          </Field>
          <Field label="Points forts">
            <textarea rows={4} placeholder="Autonomie, qualité du travail…" value={strengths} onChange={(e) => setStrengths(e.target.value)} className={textareaCls} />
          </Field>
        </form>
      </SlideOver>
    </Page>
  );
}
