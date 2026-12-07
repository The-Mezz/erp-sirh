import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Pencil, Trash2, UserPlus } from 'lucide-react';
import {
  Button, DataTable, EmptyState, Field, IconButton, Notice, Page, Panel, RowLink, SearchInput, StatusBadge,
  date, inputCls, selectCls, tdCls, trCls, useConfirm, useTable, type Tone,
} from '../components/ui';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import type { Department, Employee, Position } from '../types/sirh';

const statusMap: Record<Employee['status'], [string, Tone]> = {
  ACTIVE: ['Actif', 'ok'],
  ON_LEAVE: ['En congé', 'warn'],
  SUSPENDED: ['Suspendu', 'neutral'],
  TERMINATED: ['Sorti', 'bad'],
};

export default function EmployeesPage() {
  const { hasAnyRole } = useAuth();
  const canManage = hasAnyRole('ROLE_ADMIN', 'ROLE_HR_DIRECTOR', 'ROLE_HR_MANAGER');
  const canDelete = hasAnyRole('ROLE_ADMIN', 'ROLE_HR_DIRECTOR');
  const canView = hasAnyRole('ROLE_ADMIN', 'ROLE_HR_DIRECTOR', 'ROLE_HR_MANAGER', 'ROLE_PAYROLL_MANAGER', 'ROLE_MANAGER');
  const navigate = useNavigate();

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [params, setParams] = useSearchParams();
  const showForm = params.has('new') || params.has('edit');
  const setShowForm = (open: boolean) => setParams(open ? params : {}, { replace: false });
  const confirm = useConfirm();
  const [error, setError] = useState('');

  const emptyForm = () => ({
    matricule: '',
    firstName: '',
    lastName: '',
    cin: '',
    gender: 'M' as 'M' | 'F',
    phone: '',
    personalEmail: '',
    hireDate: new Date().toISOString().slice(0, 10),
    departmentId: '',
    positionId: '',
    cnssNumber: '',
    bankRib: '',
    dependents: '0',
    status: 'ACTIVE' as Employee['status'],
  });

  const [form, setForm] = useState(emptyForm);
  // Employé en cours de modification (null = création)
  const [editing, setEditing] = useState<Employee | null>(null);

  const loadData = async () => {
    try {
      const empRes = await api.get<Employee[]>('/employees');
      setEmployees(empRes.data);
    } catch {
      const meRes = await api.get<Employee>('/employees/me').catch(() => null);
      setEmployees(meRes ? [meRes.data] : []);
    } finally {
      setLoading(false);
    }

    try {
      const deptRes = await api.get<Department[]>('/departments');
      setDepartments(deptRes.data);
      const posRes = await api.get<Position[]>('/departments/positions').catch(() => api.get<Position[]>('/positions'));
      setPositions(posRes.data);
    } catch {
      // Ignore si accès limité
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    const id = params.get('edit');
    if (id && editing?.id !== Number(id)) {
      const emp = employees.find((e) => e.id === Number(id));
      if (emp) openEdit(emp);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, employees]);

  const closeForm = () => {
    setShowForm(false);
    setEditing(null);
    setForm(emptyForm());
    setError('');
  };

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm());
    setError('');
    setParams({ new: '' });
  };

  const openEdit = (emp: Employee) => {
    setEditing(emp);
    setForm({
      matricule: emp.matricule,
      firstName: emp.firstName,
      lastName: emp.lastName,
      cin: emp.cin ?? '',
      gender: emp.gender ?? 'M',
      phone: emp.phone ?? '',
      personalEmail: emp.personalEmail ?? '',
      hireDate: emp.hireDate,
      departmentId: emp.departmentId ? String(emp.departmentId) : '',
      positionId: emp.positionId ? String(emp.positionId) : '',
      cnssNumber: emp.cnssNumber ?? '',
      bankRib: emp.bankRib ?? '',
      dependents: String(emp.dependents ?? 0),
      status: emp.status,
    });
    setParams({ edit: String(emp.id) });
    setError('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const payload = {
      ...form,
      cin: form.cin || null,
      phone: form.phone || null,
      personalEmail: form.personalEmail || null,
      cnssNumber: form.cnssNumber || null,
      bankRib: form.bankRib || null,
      dependents: form.dependents === '' ? 0 : Number(form.dependents),
      departmentId: form.departmentId ? Number(form.departmentId) : null,
      positionId: form.positionId ? Number(form.positionId) : null,
    };
    try {
      if (editing) {
        // Le PUT remplace tous les champs : on conserve ceux absents du formulaire
        await api.put(`/employees/${editing.id}`, {
          ...payload,
          dateOfBirth: editing.dateOfBirth ?? null,
          address: editing.address ?? null,
          managerId: editing.managerId ?? null,
        });
      } else {
        await api.post('/employees', payload);
      }
      closeForm();
      await loadData();
    } catch (err: any) {
      setError(
        err.response?.data?.message ||
          (editing ? 'Erreur lors de la mise à jour de la fiche.' : 'Erreur lors de la création de la fiche employé.')
      );
    }
  };

  const handleDelete = async (emp: Employee) => {
    const ok = await confirm({
      title: `Supprimer la fiche de ${emp.firstName} ${emp.lastName} ?`,
      body: "La fiche est supprimée définitivement. Si l'employé a des contrats, congés ou bulletins, passez plutôt son statut à « Sorti ».",
      confirmLabel: 'Supprimer la fiche',
    });
    if (!ok) return;
    setError('');
    try {
      await api.delete(`/employees/${emp.id}`);
      if (editing?.id === emp.id) closeForm();
      await loadData();
    } catch (err: any) {
      setError(
        err.response?.data?.message ||
          'Suppression impossible : cet employé est lié à des contrats, congés ou bulletins. Modifiez sa fiche et passez son statut à « Sorti ».'
      );
    }
  };

  const filteredPositions = form.departmentId
    ? positions.filter((p) => p.departmentId === Number(form.departmentId))
    : positions;

  const filtered = employees.filter(
    (e) =>
      `${e.matricule} ${e.firstName} ${e.lastName} ${e.departmentName ?? ''} ${e.positionTitle ?? ''}`
        .toLowerCase()
        .includes(search.toLowerCase())
  );
  const table = useTable(
    filtered,
    {
      name: (e) => `${e.lastName} ${e.firstName}`,
      matricule: (e) => e.matricule,
      department: (e) => e.departmentName,
      position: (e) => e.positionTitle,
      hireDate: (e) => e.hireDate,
      status: (e) => statusMap[e.status]?.[0],
    },
    { key: 'name', dir: 'asc' }
  );

  const set = (k: keyof ReturnType<typeof emptyForm>) => (e: { target: { value: string } }) =>
    setForm({ ...form, [k]: e.target.value });

  if (showForm && canManage) {
    const name = editing ? `${editing.firstName} ${editing.lastName}` : '';
    return (
      <div className="max-w-3xl space-y-6">
        <button
          type="button"
          onClick={closeForm}
          className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Employés
        </button>
        <div>
          <h2 className="text-2xl font-semibold text-slate-900">{editing ? `Modifier ${name}` : 'Nouvel employé'}</h2>
          <p className="text-sm text-slate-500 mt-1">
            {editing ? `Matricule ${editing.matricule}` : 'Seuls le matricule, le nom et la date d\'embauche sont obligatoires.'}
          </p>
        </div>

        {error && <Notice tone="error">{error}</Notice>}

        <form onSubmit={handleSubmit} className="space-y-6">
          <Panel title="Identité">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <Field label="Matricule" required>
                <input required placeholder="EMP-001" value={form.matricule} onChange={set('matricule')} className={inputCls} />
              </Field>
              <div className="hidden sm:block" />
              <Field label="Prénom" required>
                <input required value={form.firstName} onChange={set('firstName')} className={inputCls} />
              </Field>
              <Field label="Nom" required>
                <input required value={form.lastName} onChange={set('lastName')} className={inputCls} />
              </Field>
              <Field label="CIN">
                <input value={form.cin} onChange={set('cin')} className={inputCls} />
              </Field>
              <Field label="Genre">
                <select value={form.gender} onChange={set('gender')} className={selectCls}>
                  <option value="M">Homme</option>
                  <option value="F">Femme</option>
                </select>
              </Field>
              <Field label="Téléphone">
                <input type="tel" value={form.phone} onChange={set('phone')} className={inputCls} />
              </Field>
              <Field label="E-mail personnel">
                <input type="email" value={form.personalEmail} onChange={set('personalEmail')} className={inputCls} />
              </Field>
            </div>
          </Panel>

          <Panel title="Affectation">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <Field label="Date d'embauche" required>
                <input type="date" required value={form.hireDate} onChange={set('hireDate')} className={inputCls} />
              </Field>
              {editing ? (
                <Field label="Statut">
                  <select value={form.status} onChange={set('status')} className={selectCls}>
                    {(Object.keys(statusMap) as Employee['status'][]).map((st) => (
                      <option key={st} value={st}>{statusMap[st][0]}</option>
                    ))}
                  </select>
                </Field>
              ) : (
                <div className="hidden sm:block" />
              )}
              <Field label="Département">
                <select
                  value={form.departmentId}
                  onChange={(e) => setForm({ ...form, departmentId: e.target.value, positionId: '' })}
                  className={selectCls}
                >
                  <option value="">Aucun</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>{d.code} — {d.name}</option>
                  ))}
                </select>
              </Field>
              <Field label="Poste">
                <select value={form.positionId} onChange={set('positionId')} className={selectCls}>
                  <option value="">Aucun</option>
                  {filteredPositions.map((p) => (
                    <option key={p.id} value={p.id}>{p.title}</option>
                  ))}
                </select>
              </Field>
            </div>
          </Panel>

          <Panel title="Paie">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <Field label="N° CNSS">
                <input value={form.cnssNumber} onChange={set('cnssNumber')} className={inputCls} />
              </Field>
              <Field label="Personnes à charge" hint="Conjoint et enfants. Réduit l'IR de 500 MAD par an et par personne, 6 au plus.">
                <input id="emp-dependents" type="number" min={0} max={20} value={form.dependents} onChange={set('dependents')} className={inputCls} />
              </Field>
              <Field label="RIB bancaire" className="sm:col-span-2">
                <input value={form.bankRib} onChange={set('bankRib')} className={`${inputCls} font-mono`} />
              </Field>
            </div>
          </Panel>

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={closeForm}>Annuler</Button>
            <Button type="submit">{editing ? 'Enregistrer' : "Créer l'employé"}</Button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <Page
      title="Employés"
      description="Les fiches des collaborateurs, leur affectation et leur statut."
      actions={canManage && <Button icon={UserPlus} onClick={openCreate}>Ajouter un employé</Button>}
    >
      {error && <Notice tone="error" onClose={() => setError('')}>{error}</Notice>}

      <DataTable
        toolbar={<SearchInput value={search} onChange={setSearch} placeholder="Nom, matricule, département" label="Rechercher un employé" />}
        table={table}
        columns={[
          { label: 'Collaborateur', sort: 'name' },
          { label: 'Matricule', sort: 'matricule' },
          { label: 'Département', sort: 'department' },
          { label: 'Poste', sort: 'position' },
          { label: 'Embauche', sort: 'hireDate' },
          { label: 'Statut', sort: 'status' },
          ...(canManage ? [{ label: 'Actions', align: 'right' as const, className: 'w-24' }] : []),
        ]}
        loading={loading}
        empty={
          search ? (
            <EmptyState
              title="Aucun employé ne correspond"
              body="Essayez un nom, un matricule ou un département."
              action={<Button variant="secondary" onClick={() => setSearch('')}>Effacer la recherche</Button>}
            />
          ) : (
            <EmptyState
              title="Aucun employé"
              body="Créez une fiche pour pouvoir saisir contrats, congés et bulletins."
              action={canManage && <Button icon={UserPlus} onClick={openCreate}>Ajouter un employé</Button>}
            />
          )
        }
      >
        {table.rows.map((emp) => (
          <tr
            key={emp.id}
            className={`${trCls} ${canView ? 'cursor-pointer' : ''}`}
            onClick={canView ? () => navigate(`/employees/${emp.id}`) : undefined}
          >
            <td className={tdCls}>
              <div className="flex items-center gap-3">
                <span className="w-8 h-8 shrink-0 rounded-full bg-slate-100 text-slate-600 grid place-items-center text-xs font-medium">
                  {emp.firstName.charAt(0)}{emp.lastName.charAt(0)}
                </span>
                <div className="min-w-0">
                  {canView ? (
                    <RowLink onClick={() => navigate(`/employees/${emp.id}`)}>{emp.firstName} {emp.lastName}</RowLink>
                  ) : (
                    <div className="font-medium text-slate-900">{emp.firstName} {emp.lastName}</div>
                  )}
                  {(emp.workEmail || emp.phone) && <div className="text-xs text-slate-500 truncate">{emp.workEmail || emp.phone}</div>}
                </div>
              </div>
            </td>
            <td className={`${tdCls} font-mono text-slate-500 whitespace-nowrap`}>{emp.matricule}</td>
            <td className={`${tdCls} text-slate-700`}>{emp.departmentName || '—'}</td>
            <td className={`${tdCls} text-slate-700`}>{emp.positionTitle || '—'}</td>
            <td className={`${tdCls} text-slate-600 whitespace-nowrap`}>{date(emp.hireDate)}</td>
            <td className={tdCls}><StatusBadge status={emp.status} map={statusMap} /></td>
            {canManage && (
              <td className={`${tdCls} text-right whitespace-nowrap`} onClick={(e) => e.stopPropagation()}>
                <IconButton icon={Pencil} label={`Modifier ${emp.firstName} ${emp.lastName}`} onClick={() => openEdit(emp)} />
                {canDelete && (
                  <IconButton icon={Trash2} tone="danger" label={`Supprimer ${emp.firstName} ${emp.lastName}`} onClick={() => handleDelete(emp)} />
                )}
              </td>
            )}
          </tr>
        ))}
      </DataTable>
    </Page>
  );
}
