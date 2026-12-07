import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeft, Briefcase, CalendarClock, Save, Send, Star, UserPlus } from 'lucide-react';
import {
  Badge, Button, DataTable, EmptyState, Field, Notice, Page, Panel, SearchInput, SlideOver, StatusBadge, Tabs,
  RowLink, date, inputCls, matches, selectCls, tdCls, textareaCls, trCls, useTable, type Tone,
} from '../components/ui';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import type {
  ApplicationStatus,
  ContractType,
  Department,
  JobApplication,
  JobOffer,
  JobOfferStatus,
  Position,
} from '../types/sirh';

const offerMap: Record<JobOfferStatus, [string, Tone]> = {
  DRAFT: ['Brouillon', 'warn'],
  PUBLISHED: ['Publiée', 'ok'],
  CLOSED: ['Clôturée', 'neutral'],
};

const applicationStatuses: { value: ApplicationStatus; label: string }[] = [
  { value: 'NEW', label: 'Nouvelle' },
  { value: 'SCREENING', label: 'Présélection' },
  { value: 'INTERVIEW', label: 'Entretien' },
  { value: 'OFFER', label: 'Proposition' },
  { value: 'HIRED', label: 'Embauché' },
  { value: 'REJECTED', label: 'Refusée' },
];

const appTone: Record<ApplicationStatus, Tone> = {
  NEW: 'neutral',
  SCREENING: 'accent',
  INTERVIEW: 'alt',
  OFFER: 'warn',
  HIRED: 'ok',
  REJECTED: 'bad',
};

interface AppDraft {
  status: ApplicationStatus;
  interviewDate: string;
  rating: string;
  recruiterNotes: string;
}

const toDraft = (a: JobApplication): AppDraft => ({
  status: a.status,
  interviewDate: a.interviewDate ? a.interviewDate.slice(0, 16) : '',
  rating: a.rating ? String(a.rating) : '',
  recruiterNotes: a.recruiterNotes ?? '',
});

const emptyCandidate = {
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  cvUrl: '',
  linkedinUrl: '',
  skills: '',
};


export default function RecruitmentPage() {
  const { hasAnyRole } = useAuth();
  const canManage = hasAnyRole('ROLE_ADMIN', 'ROLE_HR_DIRECTOR', 'ROLE_HR_MANAGER');
  const canHandleApplications = hasAnyRole('ROLE_ADMIN', 'ROLE_HR_DIRECTOR', 'ROLE_HR_MANAGER', 'ROLE_MANAGER');

  const [offers, setOffers] = useState<JobOffer[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [statusFilter, setStatusFilter] = useState<'' | JobOfferStatus>('');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  // Nouvelle offre
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [requirements, setRequirements] = useState('');
  const [contractType, setContractType] = useState<ContractType>('CDI');
  const [location, setLocation] = useState('Rabat');
  const [salaryRange, setSalaryRange] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [positionId, setPositionId] = useState('');
  const [closingDate, setClosingDate] = useState('');

  // Candidatures
  const [selectedOffer, setSelectedOffer] = useState<JobOffer | null>(null);
  const [applications, setApplications] = useState<JobApplication[]>([]);
  const [drafts, setDrafts] = useState<Record<number, AppDraft>>({});
  const [savingId, setSavingId] = useState<number | null>(null);
  const [showCandidateForm, setShowCandidateForm] = useState(false);
  const [candidate, setCandidate] = useState(emptyCandidate);
  const [params, setParams] = useSearchParams();
  const [editingApp, setEditingApp] = useState<JobApplication | null>(null);
  const creatingOffer = params.has('new') && canManage;

  const loadOffers = async () => {
    try {
      const res = await api.get<JobOffer[]>('/recruitment/offers', {
        params: statusFilter ? { status: statusFilter } : undefined,
      });
      setOffers(res.data);
    } catch {
      setError('Impossible de charger les offres d’emploi.');
    }
  };

  useEffect(() => {
    setLoading(true);
    loadOffers().finally(() => setLoading(false));
  }, [statusFilter]);

  useEffect(() => {
    if (!canManage) return;
    api.get<Department[]>('/departments').then((r) => setDepartments(r.data)).catch(() => {});
    api.get<Position[]>('/positions').then((r) => setPositions(r.data)).catch(() => {});
  }, []);

  const flash = (text: string) => {
    setError('');
    setMessage(text);
  };

  const handleCreateOffer = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    setMessage('');
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const status: JobOfferStatus = submitter?.value === 'DRAFT' ? 'DRAFT' : 'PUBLISHED';
    try {
      await api.post('/recruitment/offers', {
        title,
        description,
        requirements: requirements || null,
        contractType,
        location: location || null,
        salaryRange: salaryRange || null,
        departmentId: departmentId ? Number(departmentId) : null,
        positionId: positionId ? Number(positionId) : null,
        closingDate: closingDate || null,
        status,
      });
      setTitle('');
      setDescription('');
      setRequirements('');
      setSalaryRange('');
      setPositionId('');
      setClosingDate('');
      setParams({});
      flash(status === 'DRAFT' ? 'Offre enregistrée en brouillon.' : 'Offre publiée.');
      await loadOffers();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erreur lors de la création de l’offre.');
    }
  };

  const handlePublish = async (offer: JobOffer) => {
    try {
      await api.patch(`/recruitment/offers/${offer.id}/publish`);
      flash(`Offre « ${offer.title} » publiée.`);
      await loadOffers();
      if (selectedOffer?.id === offer.id) setSelectedOffer({ ...offer, status: 'PUBLISHED' });
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erreur lors de la publication.');
    }
  };

  const loadApplications = async (offer: JobOffer) => {
    try {
      const res = await api.get<JobApplication[]>(`/recruitment/offers/${offer.id}/applications`);
      setApplications(res.data);
      setDrafts(Object.fromEntries(res.data.map((a) => [a.id, toDraft(a)])));
    } catch {
      setApplications([]);
      setDrafts({});
      setError('Impossible de charger les candidatures.');
    }
  };

  const viewApplications = async (offer: JobOffer) => {
    setSelectedOffer(offer);
    setShowCandidateForm(false);
    setParams({ offer: String(offer.id) });
    await loadApplications(offer);
  };

  // Ouvre l'offre indiquée dans l'URL (rafraîchissement, retour arrière)
  useEffect(() => {
    const id = params.get('offer');
    if (!id) {
      if (selectedOffer) setSelectedOffer(null);
      return;
    }
    if (selectedOffer?.id === Number(id)) return;
    const offer = offers.find((o) => o.id === Number(id));
    if (offer) {
      setSelectedOffer(offer);
      loadApplications(offer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, offers]);

  const updateDraft = (id: number, patch: Partial<AppDraft>) =>
    setDrafts((d) => ({ ...d, [id]: { ...d[id], ...patch } }));

  const saveApplication = async (app: JobApplication) => {
    const d = drafts[app.id];
    if (!d) return;
    setSavingId(app.id);
    setError('');
    try {
      const res = await api.patch<JobApplication>(`/recruitment/applications/${app.id}`, {
        status: d.status,
        interviewDate: d.interviewDate || null,
        rating: d.rating ? Number(d.rating) : null,
        recruiterNotes: d.recruiterNotes || null,
      });
      setApplications((list) => list.map((a) => (a.id === app.id ? res.data : a)));
      setDrafts((all) => ({ ...all, [app.id]: toDraft(res.data) }));
      setEditingApp(null);
      flash(`Candidature de ${app.candidateFullName} mise à jour.`);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erreur lors de la mise à jour de la candidature.');
    } finally {
      setSavingId(null);
    }
  };

  const handleAddCandidate = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedOffer) return;
    setError('');
    try {
      await api.post('/recruitment/applications', {
        jobOfferId: selectedOffer.id,
        firstName: candidate.firstName,
        lastName: candidate.lastName,
        email: candidate.email,
        phone: candidate.phone || null,
        cvUrl: candidate.cvUrl || null,
        linkedinUrl: candidate.linkedinUrl || null,
        skills: candidate.skills || null,
      });
      setCandidate(emptyCandidate);
      setShowCandidateForm(false);
      flash('Candidature enregistrée.');
      await loadApplications(selectedOffer);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erreur lors de l’enregistrement de la candidature.');
    }
  };

  const isDirty = (a: JobApplication) => {
    const d = drafts[a.id];
    if (!d) return false;
    const o = toDraft(a);
    return (
      d.status !== o.status ||
      d.interviewDate !== o.interviewDate ||
      d.rating !== o.rating ||
      d.recruiterNotes !== o.recruiterNotes
    );
  };

  const filteredPositions = departmentId
    ? positions.filter((p) => p.departmentId === Number(departmentId))
    : positions;

  const notices = (
    <>
      {message && <Notice tone="success" onClose={() => setMessage('')}>{message}</Notice>}
      {error && <Notice tone="error" onClose={() => setError('')}>{error}</Notice>}
    </>
  );

  /* ---------- Vue : création d'une offre ---------- */
  // Computed before the early returns below so the hook order never changes.
  const shownOffers = offers.filter((o) => matches(query, o.title, o.departmentName, o.positionTitle, o.location));
  const table = useTable(
    shownOffers,
    {
      title: (o) => o.title,
      contract: (o) => o.contractType,
      city: (o) => o.location,
      closing: (o) => o.closingDate,
      status: (o) => offerMap[o.status]?.[0],
    },
    { key: 'title', dir: 'asc' }
  );

  if (creatingOffer) {
    return (
      <div className="max-w-3xl space-y-6">
        <button type="button" onClick={() => setParams({})} className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900 cursor-pointer">
          <ArrowLeft className="w-4 h-4" /> Recrutement
        </button>
        <div>
          <h2 className="text-2xl font-semibold text-slate-900">Nouvelle offre d'emploi</h2>
          <p className="text-sm text-slate-500 mt-1">Enregistrez-la en brouillon pour la relire, ou publiez-la directement.</p>
        </div>
        {error && <Notice tone="error">{error}</Notice>}
        <form onSubmit={handleCreateOffer} className="space-y-6">
          <Panel title="Le poste">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <Field label="Titre de l'offre" required className="sm:col-span-2">
                <input required placeholder="Développeur Java confirmé" value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} />
              </Field>
              <Field label="Département">
                <select value={departmentId} onChange={(e) => { setDepartmentId(e.target.value); setPositionId(''); }} className={selectCls}>
                  <option value="">Aucun</option>
                  {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </Field>
              <Field label="Poste du référentiel">
                <select value={positionId} onChange={(e) => setPositionId(e.target.value)} className={selectCls}>
                  <option value="">Aucun</option>
                  {filteredPositions.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                </select>
              </Field>
              <Field label="Type de contrat" required>
                <select value={contractType} onChange={(e) => setContractType(e.target.value as ContractType)} className={selectCls}>
                  {['CDI', 'CDD', 'ANAPEC', 'STAGE', 'FREELANCE'].map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </Field>
              <Field label="Ville">
                <input value={location} onChange={(e) => setLocation(e.target.value)} className={inputCls} />
              </Field>
              <Field label="Rémunération" hint="Texte libre, par exemple 12 000 à 15 000 MAD brut.">
                <input value={salaryRange} onChange={(e) => setSalaryRange(e.target.value)} className={inputCls} />
              </Field>
              <Field label="Date de clôture">
                <input type="date" value={closingDate} onChange={(e) => setClosingDate(e.target.value)} className={inputCls} />
              </Field>
            </div>
          </Panel>
          <Panel title="Annonce">
            <div className="space-y-5">
              <Field label="Description" required>
                <textarea required rows={5} value={description} onChange={(e) => setDescription(e.target.value)} className={textareaCls} />
              </Field>
              <Field label="Profil recherché">
                <textarea rows={4} value={requirements} onChange={(e) => setRequirements(e.target.value)} className={textareaCls} />
              </Field>
            </div>
          </Panel>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setParams({})}>Annuler</Button>
            <Button type="submit" variant="secondary" value="DRAFT" icon={Save}>Enregistrer en brouillon</Button>
            <Button type="submit" value="PUBLISHED" icon={Send}>Publier l'offre</Button>
          </div>
        </form>
      </div>
    );
  }

  /* ---------- Vue : une offre et son vivier de candidats ---------- */
  if (selectedOffer && canHandleApplications) {
    const o = selectedOffer;
    const draft = editingApp ? drafts[editingApp.id] : null;
    return (
      <div className="space-y-6">
        <button type="button" onClick={() => setParams({})} className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900 cursor-pointer">
          <ArrowLeft className="w-4 h-4" /> Toutes les offres
        </button>
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <h2 className="text-2xl font-semibold text-slate-900">{o.title}</h2>
              <StatusBadge status={o.status} map={offerMap} />
            </div>
            <p className="text-sm text-slate-500 mt-1">
              {[o.contractType, o.location, o.departmentName, o.salaryRange].filter(Boolean).join(', ')}
              {o.closingDate && `. Clôture le ${date(o.closingDate)}`}
            </p>
          </div>
          <div className="flex gap-2">
            {canManage && o.status === 'DRAFT' && <Button variant="secondary" icon={Send} onClick={() => handlePublish(o)}>Publier</Button>}
            <Button icon={UserPlus} onClick={() => { setError(''); setShowCandidateForm(true); }}>Ajouter un candidat</Button>
          </div>
        </header>
        {notices}

        <div className="grid gap-4 overflow-x-auto pb-2" style={{ gridTemplateColumns: `repeat(${applicationStatuses.length}, minmax(13rem, 1fr))` }}>
          {applicationStatuses.map(({ value, label }) => {
            const col = applications.filter((a) => a.status === value);
            return (
              <section key={value} className="rounded-xl bg-slate-100 border border-slate-200 flex flex-col min-h-64">
                <div className="flex items-center justify-between px-3 h-11">
                  <Badge tone={appTone[value]}>{label}</Badge>
                  <span className="text-sm text-slate-500 tabular-nums">{col.length}</span>
                </div>
                <div className="px-2 pb-2 space-y-2 flex-1">
                  {col.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setEditingApp(a)}
                      className="w-full text-left bg-white rounded-lg border border-slate-200 shadow-xs p-3 hover:border-slate-300 cursor-pointer"
                    >
                      <div className="text-sm font-medium text-slate-900 truncate">{a.candidateFullName}</div>
                      <div className="text-xs text-slate-500 truncate">{a.candidateEmail}</div>
                      <div className="flex items-center gap-3 mt-2 text-xs text-slate-500">
                        {a.rating != null && (
                          <span className="inline-flex items-center gap-1"><Star className="w-3.5 h-3.5" />{a.rating}/5</span>
                        )}
                        {a.interviewDate && (
                          <span className="inline-flex items-center gap-1"><CalendarClock className="w-3.5 h-3.5" />{date(a.interviewDate.slice(0, 10))}</span>
                        )}
                        {a.rating == null && !a.interviewDate && <span>Reçue le {date(a.appliedAt?.slice(0, 10))}</span>}
                      </div>
                    </button>
                  ))}
                  {col.length === 0 && <p className="text-xs text-slate-400 text-center py-6">Aucun candidat</p>}
                </div>
              </section>
            );
          })}
        </div>

        <SlideOver
          open={!!editingApp && !!draft}
          title={editingApp?.candidateFullName ?? ''}
          description={editingApp ? [editingApp.candidateEmail, editingApp.candidatePhone].filter(Boolean).join(' · ') : undefined}
          onClose={() => setEditingApp(null)}
          footer={
            editingApp && (
              <>
                <Button variant="secondary" onClick={() => setEditingApp(null)}>Annuler</Button>
                <Button icon={Save} disabled={!isDirty(editingApp) || savingId === editingApp.id} onClick={() => saveApplication(editingApp)}>
                  {savingId === editingApp.id ? 'Enregistrement…' : 'Enregistrer'}
                </Button>
              </>
            )
          }
        >
          {editingApp && draft && (
            <div className="space-y-5">
              {error && <Notice tone="error">{error}</Notice>}
              <Field label="Étape">
                <select value={draft.status} onChange={(e) => updateDraft(editingApp.id, { status: e.target.value as ApplicationStatus })} className={selectCls}>
                  {applicationStatuses.map((st) => <option key={st.value} value={st.value}>{st.label}</option>)}
                </select>
              </Field>
              <div className="grid grid-cols-2 gap-4">
                <Field label="Entretien">
                  <input type="datetime-local" value={draft.interviewDate} onChange={(e) => updateDraft(editingApp.id, { interviewDate: e.target.value })} className={inputCls} />
                </Field>
                <Field label="Note (sur 5)">
                  <select value={draft.rating} onChange={(e) => updateDraft(editingApp.id, { rating: e.target.value })} className={selectCls}>
                    <option value="">Non notée</option>
                    {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </Field>
              </div>
              <Field label="Commentaires du recruteur">
                <textarea rows={6} value={draft.recruiterNotes} onChange={(e) => updateDraft(editingApp.id, { recruiterNotes: e.target.value })} className={textareaCls} />
              </Field>
              <p className="text-xs text-slate-500">Candidature reçue le {date(editingApp.appliedAt?.slice(0, 10))}.</p>
            </div>
          )}
        </SlideOver>

        <SlideOver
          open={showCandidateForm}
          title="Ajouter un candidat"
          description={`Pour l'offre « ${o.title} ».`}
          onClose={() => setShowCandidateForm(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setShowCandidateForm(false)}>Annuler</Button>
              <Button type="submit" form="candidate-form">Ajouter le candidat</Button>
            </>
          }
        >
          <form id="candidate-form" onSubmit={handleAddCandidate} className="space-y-5">
            {error && <Notice tone="error">{error}</Notice>}
            <div className="grid grid-cols-2 gap-4">
              <Field label="Prénom" required>
                <input required value={candidate.firstName} onChange={(e) => setCandidate({ ...candidate, firstName: e.target.value })} className={inputCls} />
              </Field>
              <Field label="Nom" required>
                <input required value={candidate.lastName} onChange={(e) => setCandidate({ ...candidate, lastName: e.target.value })} className={inputCls} />
              </Field>
            </div>
            <Field label="E-mail" required>
              <input type="email" required value={candidate.email} onChange={(e) => setCandidate({ ...candidate, email: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Téléphone">
              <input type="tel" value={candidate.phone} onChange={(e) => setCandidate({ ...candidate, phone: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Lien vers le CV">
              <input type="url" placeholder="https://" value={candidate.cvUrl} onChange={(e) => setCandidate({ ...candidate, cvUrl: e.target.value })} className={inputCls} />
            </Field>
            <Field label="LinkedIn">
              <input type="url" placeholder="https://linkedin.com/in/…" value={candidate.linkedinUrl} onChange={(e) => setCandidate({ ...candidate, linkedinUrl: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Compétences">
              <input placeholder="Java, Spring, SQL" value={candidate.skills} onChange={(e) => setCandidate({ ...candidate, skills: e.target.value })} className={inputCls} />
            </Field>
          </form>
        </SlideOver>
      </div>
    );
  }

  /* ---------- Vue : liste des offres ---------- */
  return (
    <Page
      title="Recrutement"
      description="Les offres d'emploi et le suivi des candidats, de la réception à l'embauche."
      actions={canManage && <Button icon={Briefcase} onClick={() => { setError(''); setParams({ new: '' }); }}>Créer une offre</Button>}
    >
      {notices}
      <Tabs
        value={statusFilter || 'ALL'}
        onChange={(v) => setStatusFilter(v === 'ALL' ? '' : (v as JobOfferStatus))}
        tabs={[
          { value: 'ALL', label: 'Toutes' },
          { value: 'PUBLISHED', label: 'Publiées' },
          { value: 'DRAFT', label: 'Brouillons' },
          { value: 'CLOSED', label: 'Clôturées' },
        ]}
      />
      <DataTable
        toolbar={<SearchInput value={query} onChange={setQuery} placeholder="Intitulé, département ou ville" label="Rechercher une offre" />}
        columns={[
          { label: 'Offre', sort: 'title' },
          { label: 'Contrat', sort: 'contract' },
          { label: 'Ville', sort: 'city' },
          { label: 'Clôture', sort: 'closing' },
          { label: 'Statut', sort: 'status' },
          { label: 'Actions', align: 'right' },
        ]}
        loading={loading}
        table={table}
        empty={
          query ? (
            <EmptyState
              title="Aucune offre ne correspond"
              body="Essayez un autre intitulé, département ou ville."
              action={<Button variant="secondary" onClick={() => setQuery('')}>Effacer la recherche</Button>}
            />
          ) : statusFilter ? (
            <EmptyState
              title="Aucune offre dans cet onglet"
              body="Les offres changent d'onglet quand elles sont publiées ou clôturées."
              action={<Button variant="secondary" onClick={() => setStatusFilter('')}>Voir toutes les offres</Button>}
            />
          ) : (
            <EmptyState
              title="Aucune offre d'emploi"
              body={canManage ? 'Publiez une offre pour commencer à recevoir des candidatures.' : 'Les offres publiées par les RH apparaîtront ici.'}
              action={canManage && <Button variant="secondary" icon={Briefcase} onClick={() => setParams({ new: '' })}>Créer une offre</Button>}
            />
          )
        }
      >
        {table.rows.map((offer) => (
          <tr
            key={offer.id}
            className={`${trCls} ${canHandleApplications ? 'cursor-pointer' : ''}`}
            onClick={canHandleApplications ? () => viewApplications(offer) : undefined}
          >
            <td className={tdCls}>
              {canHandleApplications ? (
                <RowLink onClick={() => viewApplications(offer)}>{offer.title}</RowLink>
              ) : (
                <div className="font-medium text-slate-900">{offer.title}</div>
              )}
              <div className="text-xs text-slate-500">{[offer.departmentName, offer.positionTitle].filter(Boolean).join(', ') || '—'}</div>
            </td>
            <td className={`${tdCls} text-slate-700`}>{offer.contractType}</td>
            <td className={`${tdCls} text-slate-600`}>{offer.location || '—'}</td>
            <td className={`${tdCls} text-slate-600 whitespace-nowrap`}>{date(offer.closingDate)}</td>
            <td className={tdCls}><StatusBadge status={offer.status} map={offerMap} /></td>
            <td className={`${tdCls} text-right whitespace-nowrap`} onClick={(e) => e.stopPropagation()}>
              <div className="inline-flex gap-2">
                {canManage && offer.status === 'DRAFT' && (
                  <Button size="sm" variant="secondary" icon={Send} onClick={() => handlePublish(offer)}>Publier</Button>
                )}
                {canHandleApplications && (
                  <Button size="sm" variant="ghost" onClick={() => viewApplications(offer)}>Voir les candidats</Button>
                )}
              </div>
            </td>
          </tr>
        ))}
      </DataTable>
    </Page>
  );
}
