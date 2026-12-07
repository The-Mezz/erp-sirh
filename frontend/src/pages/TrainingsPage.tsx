import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Plus, UserPlus, X } from 'lucide-react';
import {
  Button, DataTable, EmptyState, Field, Notice, Page, SearchInput, SlideOver, StatusBadge, Tabs,
  RowLink, date, dateRange, inputCls, matches, selectCls, tdCls, trCls, useConfirm, useTable, type Tone,
} from '../components/ui';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import type { Employee, Training, TrainingEnrollment } from '../types/sirh';

const enrollMap: Record<TrainingEnrollment['status'], [string, Tone]> = {
  ENROLLED: ['Inscrit', 'accent'],
  COMPLETED: ['Terminé', 'ok'],
  DROPPED: ['Abandon', 'neutral'],
};

const trainingMap: Record<Training['status'], [string, Tone]> = {
  PLANNED: ['Planifiée', 'accent'],
  ONGOING: ['En cours', 'warn'],
  COMPLETED: ['Terminée', 'ok'],
  CANCELLED: ['Annulée', 'neutral'],
};

const CATEGORIES = ['Technique', 'Management', 'Soft skills', 'Réglementaire', 'Langues'];

export default function TrainingsPage() {
  const { hasAnyRole } = useAuth();
  const canManage = hasAnyRole('ROLE_ADMIN', 'ROLE_HR_DIRECTOR', 'ROLE_HR_MANAGER');
  const canEnroll = hasAnyRole('ROLE_ADMIN', 'ROLE_HR_DIRECTOR', 'ROLE_HR_MANAGER', 'ROLE_MANAGER');

  const [trainings, setTrainings] = useState<Training[]>([]);
  const [title, setTitle] = useState('');
  const [trainer, setTrainer] = useState('');
  const [category, setCategory] = useState('Technique');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(new Date().toISOString().slice(0, 10));

  const [maxParticipants, setMaxParticipants] = useState('20');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  // Inscriptions
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [selected, setSelected] = useState<Training | null>(null);
  const [enrollments, setEnrollments] = useState<TrainingEnrollment[]>([]);
  const [enrollEmployeeId, setEnrollEmployeeId] = useState('');
  const [myTrainings, setMyTrainings] = useState<TrainingEnrollment[]>([]);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'catalog' | 'mine'>('catalog');
  const [query, setQuery] = useState('');
  const [scores, setScores] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const confirm = useConfirm();

  const loadTrainings = async () => {
    try {
      const res = await api.get<Training[]>('/trainings');
      setTrainings(res.data);
    } catch {
      setError('Impossible de charger les formations. Rechargez la page pour réessayer.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTrainings();
    api.get<TrainingEnrollment[]>('/trainings/me').then((r) => setMyTrainings(r.data)).catch(() => {});
    if (canEnroll) {
      api.get<Employee[]>('/employees').then((r) => setEmployees(r.data)).catch(() => {});
    }
  }, []);

  const flash = (text: string) => {
    setError('');
    setMessage(text);
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      await api.post('/trainings', {
        title,
        trainer,
        category,
        startDate,
        endDate,
        maxParticipants: maxParticipants ? Number(maxParticipants) : null,
      });
      setTitle('');
      setTrainer('');
      setOpen(false);
      flash('Formation ajoutée au catalogue.');
      await loadTrainings();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erreur lors de la création de la formation.');
    }
  };

  const loadEnrollments = async (t: Training) => {
    try {
      const res = await api.get<TrainingEnrollment[]>(`/trainings/${t.id}/enrollments`);
      setEnrollments(res.data);
    } catch {
      setEnrollments([]);
      setError('Impossible de charger les participants.');
    }
  };

  const openParticipants = async (t: Training) => {
    setSelected(t);
    setEnrollEmployeeId('');
    await loadEnrollments(t);
  };

  const handleEnroll = async (e: FormEvent) => {
    e.preventDefault();
    if (!selected || !enrollEmployeeId) return;
    setError('');
    setMessage('');
    try {
      const res = await api.post<TrainingEnrollment>(`/trainings/${selected.id}/enroll/${enrollEmployeeId}`);
      setEnrollEmployeeId('');
      flash(`${res.data.employeeFullName} inscrit(e) à « ${selected.title} ».`);
      await loadEnrollments(selected);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Inscription impossible.');
    }
  };

  const handleEnrollmentStatus = async (en: TrainingEnrollment, status: TrainingEnrollment['status']) => {
    let params: Record<string, string> = { status };
    if (status === 'COMPLETED') {
      const score = scores[en.id] ?? '';
      if (score.trim()) params = { ...params, score: score.trim().replace(',', '.') };
    }
    if (status === 'DROPPED') {
      const ok = await confirm({
        title: `Marquer l'abandon de ${en.employeeFullName} ?`,
        body: selected ? `${en.employeeFullName} ne sera plus compté parmi les participants de « ${selected.title} ».` : undefined,
        confirmLabel: "Marquer l'abandon",
      });
      if (!ok) return;
    }
    setError('');
    try {
      await api.patch(`/trainings/enrollments/${en.id}`, null, { params });
      if (selected) await loadEnrollments(selected);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Mise à jour impossible.');
    }
  };

  const enrolledIds = new Set(enrollments.map((en) => en.employeeId));
  const availableEmployees = employees.filter((emp) => !enrolledIds.has(emp.id) && emp.status !== 'TERMINATED');
  const isFull = selected?.maxParticipants != null && enrollments.length >= selected.maxParticipants;

  const shown = trainings.filter((t) => matches(query, t.title, t.trainer, t.category));
  const table = useTable(
    shown,
    {
      title: (t) => t.title,
      category: (t) => t.category,
      start: (t) => t.startDate,
      seats: (t) => t.maxParticipants,
      status: (t) => trainingMap[t.status]?.[0],
    },
    { key: 'start', dir: 'desc' }
  );
  const mine = useTable(
    myTrainings,
    { title: (en) => en.trainingTitle, status: (en) => enrollMap[en.status]?.[0], score: (en) => en.score },
    { key: 'title', dir: 'asc' }
  );
  const activeCount = enrollments.filter((en) => en.status !== 'DROPPED').length;

  return (
    <Page
      title="Formations"
      description="Le catalogue des sessions et l'inscription des collaborateurs."
      actions={canManage && <Button icon={Plus} onClick={() => { setError(''); setOpen(true); }}>Ajouter une formation</Button>}
    >
      {error && !open && !selected && <Notice tone="error" onClose={() => setError('')}>{error}</Notice>}
      {message && <Notice tone="success" onClose={() => setMessage('')}>{message}</Notice>}

      {myTrainings.length > 0 && (
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { value: 'catalog', label: 'Catalogue', count: trainings.length },
            { value: 'mine', label: 'Mes formations', count: myTrainings.length },
          ]}
        />
      )}

      {tab === 'mine' && myTrainings.length > 0 ? (
        <DataTable
          table={mine}
          columns={[{ label: 'Formation', sort: 'title' }, { label: 'Statut', sort: 'status' }, { label: 'Note', align: 'right', sort: 'score' }]}
        >
          {mine.rows.map((en) => (
            <tr key={en.id} className={trCls}>
              <td className={`${tdCls} font-medium text-slate-900`}>{en.trainingTitle}</td>
              <td className={tdCls}><StatusBadge status={en.status} map={enrollMap} /></td>
              <td className={`${tdCls} text-right tabular-nums text-slate-700`}>{en.score ?? '—'}</td>
            </tr>
          ))}
        </DataTable>
      ) : (
        <DataTable
          toolbar={<SearchInput value={query} onChange={setQuery} placeholder="Intitulé, formateur, catégorie" label="Rechercher une formation" />}
          columns={[
            { label: 'Formation', sort: 'title' },
            { label: 'Catégorie', sort: 'category' },
            { label: 'Dates', sort: 'start' },
            { label: 'Places', align: 'right', sort: 'seats' },
            { label: 'Statut', sort: 'status' },
          ]}
          loading={loading}
          table={table}
          empty={
            query ? (
              <EmptyState
                title="Aucune formation ne correspond"
                body="Essayez un autre intitulé ou formateur."
                action={<Button variant="secondary" onClick={() => setQuery('')}>Effacer la recherche</Button>}
              />
            ) : (
              <EmptyState
                title="Aucune formation planifiée"
                body="Ajoutez une session au catalogue pour y inscrire des collaborateurs."
                action={canManage && <Button variant="secondary" icon={Plus} onClick={() => setOpen(true)}>Ajouter une formation</Button>}
              />
            )
          }
        >
          {table.rows.map((t) => (
            <tr
              key={t.id}
              className={`${trCls} ${canEnroll ? 'cursor-pointer' : ''}`}
              onClick={canEnroll ? () => openParticipants(t) : undefined}
            >
              <td className={tdCls}>
                {canEnroll ? (
                  <RowLink onClick={() => openParticipants(t)}>{t.title}</RowLink>
                ) : (
                  <div className="font-medium text-slate-900">{t.title}</div>
                )}
                <div className="text-xs text-slate-500">{t.trainer || 'Formateur à définir'}</div>
              </td>
              <td className={`${tdCls} text-slate-600`}>{t.category || '—'}</td>
              <td className={`${tdCls} text-slate-600 whitespace-nowrap`}>{dateRange(t.startDate, t.endDate)}</td>
              <td className={`${tdCls} text-right text-slate-600 tabular-nums`}>{t.maxParticipants ?? '—'}</td>
              <td className={tdCls}><StatusBadge status={t.status} map={trainingMap} /></td>
            </tr>
          ))}
        </DataTable>
      )}

      <SlideOver
        open={!!selected}
        width="lg"
        title={selected?.title ?? ''}
        description={
          selected
            ? `${date(selected.startDate)} – ${date(selected.endDate)} · ${activeCount}${selected.maxParticipants != null ? ` / ${selected.maxParticipants}` : ''} participant${activeCount > 1 ? 's' : ''}`
            : undefined
        }
        onClose={() => setSelected(null)}
      >
        <div className="space-y-6">
          {error && <Notice tone="error">{error}</Notice>}
          <form onSubmit={handleEnroll} className="flex items-end gap-3">
            <Field label="Inscrire un collaborateur" className="flex-1">
              <select
                value={enrollEmployeeId}
                onChange={(e) => setEnrollEmployeeId(e.target.value)}
                disabled={isFull}
                className={selectCls}
              >
                <option value="">{isFull ? 'Session complète' : 'Choisir un collaborateur'}</option>
                {availableEmployees.map((emp) => (
                  <option key={emp.id} value={emp.id}>{emp.matricule} — {emp.firstName} {emp.lastName}</option>
                ))}
              </select>
            </Field>
            <Button type="submit" icon={UserPlus} disabled={!enrollEmployeeId || isFull}>Inscrire</Button>
          </form>

          <div className="rounded-lg border border-slate-200 overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200">
                  <th className="px-4 h-10 text-xs font-medium text-slate-500">Collaborateur</th>
                  <th className="px-4 h-10 text-xs font-medium text-slate-500">Statut</th>
                  <th className="px-4 h-10 text-xs font-medium text-slate-500">Note</th>
                  {canManage && <th className="px-4 h-10 text-xs font-medium text-slate-500 text-right">Suivi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {enrollments.length === 0 && (
                  <tr>
                    <td colSpan={canManage ? 4 : 3} className="px-4 py-8 text-center text-sm text-slate-500">
                      Personne n'est encore inscrit.
                    </td>
                  </tr>
                )}
                {enrollments.map((en) => (
                  <tr key={en.id}>
                    <td className={`${tdCls} font-medium text-slate-900`}>{en.employeeFullName}</td>
                    <td className={tdCls}><StatusBadge status={en.status} map={enrollMap} /></td>
                    <td className={tdCls}>
                      {canManage && en.status === 'ENROLLED' ? (
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          max="20"
                          placeholder="Note"
                          aria-label={`Note de ${en.employeeFullName}`}
                          value={scores[en.id] ?? ''}
                          onChange={(e) => setScores({ ...scores, [en.id]: e.target.value })}
                          className={`${inputCls} h-8 w-20`}
                        />
                      ) : (
                        <span className="tabular-nums text-slate-700">{en.score ?? '—'}</span>
                      )}
                    </td>
                    {canManage && (
                      <td className={`${tdCls} text-right whitespace-nowrap`}>
                        {en.status === 'ENROLLED' && (
                          <div className="inline-flex gap-1">
                            <Button size="sm" variant="secondary" icon={CheckCircle2} onClick={() => handleEnrollmentStatus(en, 'COMPLETED')}>
                              Marquer terminé
                            </Button>
                            <Button size="sm" variant="danger-ghost" icon={X} onClick={() => handleEnrollmentStatus(en, 'DROPPED')}>
                              Marquer l'abandon
                            </Button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </SlideOver>

      <SlideOver
        open={open}
        title="Nouvelle formation"
        description="La session apparaît dans le catalogue dès sa création."
        onClose={() => setOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>Annuler</Button>
            <Button type="submit" form="training-form">Ajouter au catalogue</Button>
          </>
        }
      >
        <form id="training-form" onSubmit={handleCreate} className="space-y-5">
          {error && <Notice tone="error">{error}</Notice>}
          <Field label="Intitulé" required>
            <input required placeholder="Architecture microservices avec Spring Boot" value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Formateur">
              <input placeholder="Cabinet ou interne" value={trainer} onChange={(e) => setTrainer(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Catégorie">
              <select value={category} onChange={(e) => setCategory(e.target.value)} className={selectCls}>
                {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Début" required>
              <input type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Fin" required>
              <input type="date" required value={endDate} onChange={(e) => setEndDate(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Places">
              <input type="number" min="1" value={maxParticipants} onChange={(e) => setMaxParticipants(e.target.value)} className={inputCls} />
            </Field>
          </div>
        </form>
      </SlideOver>
    </Page>
  );
}
