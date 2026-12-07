import { useEffect, useState, type FormEvent } from 'react';
import { Plus, Trash2, Pencil } from 'lucide-react';
import {
  Button, DataTable, EmptyState, Field, IconButton, Notice, Page, SearchInput, SlideOver, Tabs, useTable,
  inputCls, matches, selectCls, tdCls, textareaCls, trCls, useConfirm,
} from '../components/ui';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import type { Department, Position } from '../types/sirh';

export default function DepartmentsPage() {
  const { hasAnyRole } = useAuth();
  const canManage = hasAnyRole('ROLE_ADMIN', 'ROLE_HR_DIRECTOR', 'ROLE_HR_MANAGER');
  const canDelete = hasAnyRole('ROLE_ADMIN', 'ROLE_HR_DIRECTOR');

  const [departments, setDepartments] = useState<Department[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [deptCode, setDeptCode] = useState('');
  const [deptName, setDeptName] = useState('');
  const [deptDesc, setDeptDesc] = useState('');

  const [posCode, setPosCode] = useState('');
  const [posTitle, setPosTitle] = useState('');
  const [posDeptId, setPosDeptId] = useState('');
  const [posMin, setPosMin] = useState('');
  const [posMax, setPosMax] = useState('');
  // Poste en cours de modification (null = création)
  const [editingPos, setEditingPos] = useState<Position | null>(null);
  const confirm = useConfirm();
  const [tab, setTab] = useState<'departments' | 'positions'>('departments');
  const [query, setQuery] = useState('');
  const [drawer, setDrawer] = useState<'department' | 'position' | null>(null);

  // `loading` only covers the first load: reloads after a save keep the table on screen.
  const loadData = async () => {
    try {
      const deptRes = await api.get<Department[]>('/departments');
      setDepartments(deptRes.data);
      if (deptRes.data.length > 0 && !posDeptId) {
        setPosDeptId(String(deptRes.data[0].id));
      }
      try {
        const posRes = await api.get<Position[]>('/departments/positions');
        setPositions(posRes.data);
      } catch {
        const posRes = await api.get<Position[]>('/positions');
        setPositions(posRes.data);
      }
    } catch {
      setError('Impossible de charger les départements et postes.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateDepartment = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/departments', {
        code: deptCode.toUpperCase(),
        name: deptName,
        description: deptDesc || null,
      });
      setDeptCode('');
      setDeptName('');
      setDeptDesc('');
      setDrawer(null);
      await loadData();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erreur lors de la création du département.');
    }
  };

  const handleDeleteDepartment = async (d: Department) => {
    const ok = await confirm({
      title: `Supprimer le département « ${d.name} » ?`,
      body: 'La suppression échoue si des employés ou des postes y sont rattachés.',
      confirmLabel: 'Supprimer le département',
    });
    if (!ok) return;
    try {
      await api.delete(`/departments/${d.id}`);
      await loadData();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Suppression impossible (département lié à des employés/postes).');
    }
  };

  const resetPositionForm = () => {
    setEditingPos(null);
    setPosCode('');
    setPosTitle('');
    setPosMin('');
    setPosMax('');
  };

  const startEditPosition = (p: Position) => {
    setEditingPos(p);
    setPosCode(p.code);
    setPosTitle(p.title);
    setPosDeptId(String(p.departmentId));
    setPosMin(p.baseSalaryMin != null ? String(p.baseSalaryMin) : '');
    setPosMax(p.baseSalaryMax != null ? String(p.baseSalaryMax) : '');
    setError('');
    setDrawer('position');
  };

  const handleSubmitPosition = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (posMin && posMax && Number(posMin) > Number(posMax)) {
      setError('Le salaire minimum doit être inférieur ou égal au salaire maximum.');
      return;
    }
    const payload = {
      code: posCode.toUpperCase(),
      title: posTitle,
      departmentId: Number(posDeptId),
      baseSalaryMin: posMin ? Number(posMin) : null,
      baseSalaryMax: posMax ? Number(posMax) : null,
      description: editingPos?.description ?? null,
    };
    try {
      if (editingPos) {
        await api.put(`/positions/${editingPos.id}`, payload);
      } else {
        await api.post('/positions', payload);
      }
      resetPositionForm();
      setDrawer(null);
      await loadData();
    } catch (err: any) {
      setError(
        err.response?.data?.message ||
          (editingPos ? 'Erreur lors de la mise à jour du poste.' : 'Erreur lors de la création du poste.')
      );
    }
  };

  const handleDeletePosition = async (p: Position) => {
    const ok = await confirm({
      title: `Supprimer le poste « ${p.title} » ?`,
      body: 'La suppression échoue si le poste est occupé ou lié à une offre.',
      confirmLabel: 'Supprimer le poste',
    });
    if (!ok) return;
    setError('');
    try {
      await api.delete(`/positions/${p.id}`);
      if (editingPos?.id === p.id) resetPositionForm();
      await loadData();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Suppression impossible (poste occupé par des employés ou lié à des offres).');
    }
  };

  const shownDepartments = departments.filter((d) => matches(query, d.code, d.name, d.managerFullName, d.description));
  const shownPositions = positions.filter((p) => matches(query, p.code, p.title, p.departmentName));
  const deptTable = useTable(
    shownDepartments,
    { code: (d) => d.code, name: (d) => d.name, manager: (d) => d.managerFullName },
    { key: 'name', dir: 'asc' }
  );
  const posTable = useTable(
    shownPositions,
    {
      code: (p) => p.code,
      title: (p) => p.title,
      department: (p) => p.departmentName,
      salary: (p) => (p.baseSalaryMin != null ? Number(p.baseSalaryMin) : null),
    },
    { key: 'title', dir: 'asc' }
  );
  const openCreate = () => {
    setError('');
    if (tab === 'departments') setDrawer('department');
    else {
      resetPositionForm();
      setDrawer('position');
    }
  };

  return (
    <Page
      title="Départements & Postes"
      description="La structure de l'entreprise et le référentiel des métiers, avec leurs fourchettes de salaire."
      actions={
        canManage && (
          <Button icon={Plus} onClick={openCreate}>
            {tab === 'departments' ? 'Créer un département' : 'Créer un poste'}
          </Button>
        )
      }
    >
      {error && !drawer && <Notice tone="error" onClose={() => setError('')}>{error}</Notice>}

      <Tabs
        value={tab}
        onChange={(v) => {
          setTab(v);
          setQuery('');
        }}
        tabs={[
          { value: 'departments', label: 'Départements', count: loading ? undefined : departments.length },
          { value: 'positions', label: 'Postes', count: loading ? undefined : positions.length },
        ]}
      />

      {tab === 'departments' ? (
        <DataTable
          toolbar={<SearchInput value={query} onChange={setQuery} placeholder="Code, nom ou manager" label="Rechercher un département" />}
          columns={[
            { label: 'Code', className: 'w-24', sort: 'code' },
            { label: 'Département', sort: 'name' },
            { label: 'Manager', sort: 'manager' },
            { label: 'Description' },
            ...(canDelete ? [{ label: 'Actions', align: 'right' as const, className: 'w-20' }] : []),
          ]}
          loading={loading}
          table={deptTable}
          empty={
            <EmptyState
              title={query ? 'Aucun département ne correspond' : 'Aucun département'}
              body={query ? 'Essayez un autre code ou intitulé.' : 'Créez le premier département pour y rattacher des postes.'}
              action={
                query ? (
                  <Button variant="secondary" onClick={() => setQuery('')}>Effacer la recherche</Button>
                ) : (
                  canManage && <Button variant="secondary" icon={Plus} onClick={openCreate}>Créer un département</Button>
                )
              }
            />
          }
        >
          {deptTable.rows.map((d) => (
            <tr key={d.id} className={trCls}>
              <td className={`${tdCls} font-mono text-slate-500 whitespace-nowrap`}>{d.code}</td>
              <td className={`${tdCls} font-medium text-slate-900`}>{d.name}</td>
              <td className={`${tdCls} text-slate-600`}>{d.managerFullName || '—'}</td>
              <td className={`${tdCls} text-slate-500 min-w-64 max-w-md`}>{d.description || '—'}</td>
              {canDelete && (
                <td className={`${tdCls} text-right`}>
                  <IconButton icon={Trash2} tone="danger" label={`Supprimer ${d.name}`} onClick={() => handleDeleteDepartment(d)} />
                </td>
              )}
            </tr>
          ))}
        </DataTable>
      ) : (
        <DataTable
          toolbar={<SearchInput value={query} onChange={setQuery} placeholder="Code, intitulé ou département" label="Rechercher un poste" />}
          columns={[
            { label: 'Code', className: 'w-32', sort: 'code' },
            { label: 'Poste', sort: 'title' },
            { label: 'Département', sort: 'department' },
            { label: 'Fourchette salariale', align: 'right', sort: 'salary' },
            ...(canManage ? [{ label: 'Actions', align: 'right' as const, className: 'w-24' }] : []),
          ]}
          loading={loading}
          table={posTable}
          empty={
            <EmptyState
              title={query ? 'Aucun poste ne correspond' : 'Aucun poste'}
              body={query ? 'Essayez un autre code ou intitulé.' : 'Ajoutez un poste pour pouvoir affecter des employés.'}
              action={
                query ? (
                  <Button variant="secondary" onClick={() => setQuery('')}>Effacer la recherche</Button>
                ) : (
                  canManage && <Button variant="secondary" icon={Plus} onClick={openCreate}>Créer un poste</Button>
                )
              }
            />
          }
        >
          {posTable.rows.map((p) => (
            <tr key={p.id} className={trCls}>
              <td className={`${tdCls} font-mono text-slate-500 whitespace-nowrap`}>{p.code}</td>
              <td className={`${tdCls} font-medium text-slate-900`}>{p.title}</td>
              <td className={`${tdCls} text-slate-600`}>{p.departmentName}</td>
              <td className={`${tdCls} text-right text-slate-700 tabular-nums whitespace-nowrap`}>
                {p.baseSalaryMin || p.baseSalaryMax
                  ? `${p.baseSalaryMin ?? '—'} – ${p.baseSalaryMax ?? '—'} MAD`
                  : <span className="text-slate-400">Non définie</span>}
              </td>
              {canManage && (
                <td className={`${tdCls} text-right whitespace-nowrap`}>
                  <IconButton icon={Pencil} label={`Modifier ${p.title}`} onClick={() => startEditPosition(p)} />
                  {canDelete && (
                    <IconButton icon={Trash2} tone="danger" label={`Supprimer ${p.title}`} onClick={() => handleDeletePosition(p)} />
                  )}
                </td>
              )}
            </tr>
          ))}
        </DataTable>
      )}

      <SlideOver
        open={drawer === 'department'}
        title="Nouveau département"
        description="Le code apparaît sur les fiches et les rapports."
        onClose={() => setDrawer(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDrawer(null)}>Annuler</Button>
            <Button type="submit" form="dept-form">Créer le département</Button>
          </>
        }
      >
        <form id="dept-form" onSubmit={handleCreateDepartment} className="space-y-5">
          {error && <Notice tone="error">{error}</Notice>}
          <Field label="Code" required hint="Deux à quatre lettres, par exemple RH ou FIN.">
            <input required value={deptCode} onChange={(e) => setDeptCode(e.target.value)} className={inputCls} />
          </Field>
          <Field label="Intitulé" required>
            <input required placeholder="Ressources humaines" value={deptName} onChange={(e) => setDeptName(e.target.value)} className={inputCls} />
          </Field>
          <Field label="Description">
            <textarea rows={3} placeholder="Missions principales" value={deptDesc} onChange={(e) => setDeptDesc(e.target.value)} className={textareaCls} />
          </Field>
        </form>
      </SlideOver>

      <SlideOver
        open={drawer === 'position'}
        title={editingPos ? `Modifier ${editingPos.title}` : 'Nouveau poste'}
        description="La fourchette salariale sert de repère lors de la création des contrats."
        onClose={() => {
          setDrawer(null);
          resetPositionForm();
        }}
        footer={
          <>
            <Button variant="secondary" onClick={() => { setDrawer(null); resetPositionForm(); }}>Annuler</Button>
            <Button type="submit" form="pos-form">{editingPos ? 'Enregistrer' : 'Créer le poste'}</Button>
          </>
        }
      >
        <form id="pos-form" onSubmit={handleSubmitPosition} className="space-y-5">
          {error && <Notice tone="error">{error}</Notice>}
          <Field label="Département" required>
            <select required value={posDeptId} onChange={(e) => setPosDeptId(e.target.value)} className={selectCls}>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>{d.code} — {d.name}</option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Code" required>
              <input required placeholder="DEV-JAVA" value={posCode} onChange={(e) => setPosCode(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Intitulé" required>
              <input required placeholder="Ingénieur backend" value={posTitle} onChange={(e) => setPosTitle(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Salaire min. (MAD)">
              <input type="number" placeholder="8000" value={posMin} onChange={(e) => setPosMin(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Salaire max. (MAD)">
              <input type="number" placeholder="16000" value={posMax} onChange={(e) => setPosMax(e.target.value)} className={inputCls} />
            </Field>
          </div>
        </form>
      </SlideOver>
    </Page>
  );
}
