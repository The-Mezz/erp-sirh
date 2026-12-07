import { useEffect, useState, type FormEvent } from 'react';
import { KeyRound, RefreshCw, UserPlus } from 'lucide-react';
import {
  Badge, Button, DataTable, EmptyState, Field, IconButton, Notice, Page, SearchInput, SlideOver, Tabs,
  date, inputCls, matches, selectCls, tdCls, trCls, useTable,
} from '../components/ui';
import api from '../services/api';
import type { Employee, RoleName, UserAccount } from '../types/sirh';

interface RoleItem {
  code: string;
  label: string;
  description: string;
  systemRole: boolean;
  grantedRoles?: string[];
}

const DEFAULT_ROLES: RoleItem[] = [
  { code: 'ROLE_EMPLOYEE', label: 'Collaborateur', description: 'Accès espace personnel, pointage, congés et bulletins', systemRole: true },
  { code: 'ROLE_MANAGER', label: 'Manager', description: 'Validation N+1 des congés et évaluations équipe', systemRole: true },
  { code: 'ROLE_HR_MANAGER', label: 'Responsable RH', description: 'Gestion employés, contrats, recrutement et formations', systemRole: true },
  { code: 'ROLE_PAYROLL_MANAGER', label: 'Gestionnaire Paie', description: 'Génération et validation des bulletins de paie', systemRole: true },
  { code: 'ROLE_HR_DIRECTOR', label: 'Directeur RH', description: 'Supervision complète RH, paie et habilitations', systemRole: true },
  { code: 'ROLE_ADMIN', label: 'Administrateur', description: 'Accès total système et sécurité', systemRole: true },
];

export default function UsersPage() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [rolesList, setRolesList] = useState<RoleItem[]>(DEFAULT_ROLES);
  const [accounts, setAccounts] = useState<UserAccount[]>([]);
  const [accountsLoading, setAccountsLoading] = useState(true);
  const [accountsError, setAccountsError] = useState('');
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [selectedRoles, setSelectedRoles] = useState<string[]>(['ROLE_EMPLOYEE']);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Formulaire création de rôle par l'admin
  const [roleCode, setRoleCode] = useState('');
  const [roleLabel, setRoleLabel] = useState('');
  const [roleDesc, setRoleDesc] = useState('');
  const [roleGranted, setRoleGranted] = useState<RoleName[]>(['ROLE_EMPLOYEE']);
  const [roleLoading, setRoleLoading] = useState(false);
  const [tab, setTab] = useState<'accounts' | 'roles'>('accounts');
  const [drawer, setDrawer] = useState<'account' | 'role' | null>(null);
  const [query, setQuery] = useState('');

  const loadRoles = () => {
    api.get<RoleItem[]>('/auth/roles')
      .then((res) => {
        if (Array.isArray(res.data) && res.data.length > 0) {
          setRolesList(res.data);
        }
      })
      .catch(() => {});
  };

  const loadAccounts = () => {
    setAccountsLoading(true);
    setAccountsError('');
    api.get<UserAccount[]>('/auth/users')
      .then((res) => setAccounts(res.data))
      .catch(() => setAccountsError('Impossible de charger la liste des comptes. Réessayez dans un instant.'))
      .finally(() => setAccountsLoading(false));
  };

  useEffect(() => {
    api.get<Employee[]>('/employees').then((res) => setEmployees(res.data)).catch(() => {});
    loadRoles();
    loadAccounts();
  }, []);

  const roleDisplayName = (code: string) => rolesList.find((r) => r.code === code)?.label ?? code.replace('ROLE_', '');

  const handleEmployeeSelect = (empId: string) => {
    setSelectedEmployeeId(empId);
    const emp = employees.find((e) => String(e.id) === empId);
    if (emp) {
      const slug = `${emp.firstName}.${emp.lastName}`
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, '');
      setEmail(emp.workEmail || `${slug}@erp-sirh.ma`);
    }
  };

  const toggleGranted = (role: RoleName) => {
    setRoleGranted((prev) =>
      prev.includes(role) ? (prev.length > 1 ? prev.filter((r) => r !== role) : prev) : [...prev, role]
    );
  };

  const toggleRole = (role: string) => {
    setSelectedRoles((prev) =>
      prev.includes(role) ? (prev.length > 1 ? prev.filter((r) => r !== role) : prev) : [...prev, role]
    );
  };

  const handleCreateRole = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setRoleLoading(true);
    try {
      const res = await api.post<RoleItem>('/auth/roles', {
        code: roleCode.trim(),
        label: roleLabel.trim(),
        description: roleDesc.trim() || null,
        grantedRoles: roleGranted,
      });
      setRolesList((prev) => (prev.some((r) => r.code === res.data.code) ? prev : [...prev, res.data]));
      setSuccess(`Rôle ${res.data.code} (${res.data.label}) créé avec succès.`);
      setRoleCode('');
      setRoleLabel('');
      setRoleDesc('');
      setRoleGranted(['ROLE_EMPLOYEE']);
      setDrawer(null);
      setTab('roles');
    } catch (err: any) {
      setError(err.response?.data?.message || err.response?.data?.error || 'Impossible de créer le rôle.');
    } finally {
      setRoleLoading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);
    try {
      await api.post('/auth/users', {
        email: email.trim(),
        password,
        roles: selectedRoles,
        employeeId: selectedEmployeeId ? Number(selectedEmployeeId) : null,
      });
      loadAccounts();
      setSuccess(`Compte ${email.trim()} créé avec succès.`);
      setEmail('');
      setPassword('');
      setSelectedEmployeeId('');
      setSelectedRoles(['ROLE_EMPLOYEE']);
      setDrawer(null);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Impossible de créer le compte utilisateur.');
    } finally {
      setLoading(false);
    }
  };

  const shownAccounts = accounts.filter((a) => matches(query, a.email, a.employeeName, a.employeeMatricule, ...a.roles.map(roleDisplayName)));
  const systemRoles = rolesList.filter((r) => r.systemRole);
  const accountsTable = useTable(
    shownAccounts,
    {
      email: (a) => a.email,
      employee: (a) => a.employeeName,
      roles: (a) => a.roles.map(roleDisplayName).join(', '),
      status: (a) => (a.enabled ? 'Actif' : 'Désactivé'),
      created: (a) => a.createdAt,
    },
    { key: 'email', dir: 'asc' }
  );
  const rolesTable = useTable(
    rolesList,
    { label: (r) => r.label, code: (r) => r.code, type: (r) => (r.systemRole ? 'Système' : 'Personnalisé') },
    { key: 'label', dir: 'asc' }
  );

  const roleCheckbox = (role: RoleItem, checked: boolean, onToggle: () => void) => (
    <label key={role.code} className="flex items-start gap-3 px-4 py-3 cursor-pointer hover:bg-slate-50">
      <input type="checkbox" checked={checked} onChange={onToggle} className="mt-0.5 w-4 h-4" />
      <span className="min-w-0">
        <span className="block text-sm font-medium text-slate-900">{role.label}</span>
        {role.description && <span className="block text-xs text-slate-500">{role.description}</span>}
      </span>
    </label>
  );

  return (
    <Page
      title="Utilisateurs & Rôles"
      description="Les comptes de connexion et leurs habilitations. Un rôle personnalisé hérite des accès des rôles système choisis."
      actions={
        <Button
          icon={tab === 'accounts' ? UserPlus : KeyRound}
          onClick={() => { setError(''); setSuccess(''); setDrawer(tab === 'accounts' ? 'account' : 'role'); }}
        >
          {tab === 'accounts' ? 'Créer un compte' : 'Créer un rôle'}
        </Button>
      }
    >
      {error && !drawer && <Notice tone="error" onClose={() => setError('')}>{error}</Notice>}
      {success && <Notice tone="success" onClose={() => setSuccess('')}>{success}</Notice>}

      <Tabs
        value={tab}
        onChange={(v) => { setTab(v); setQuery(''); }}
        tabs={[
          { value: 'accounts', label: 'Comptes', count: accounts.length },
          { value: 'roles', label: 'Rôles', count: rolesList.length },
        ]}
      />

      {tab === 'accounts' ? (
        <DataTable
          toolbar={
            <>
              <SearchInput value={query} onChange={setQuery} placeholder="E-mail, employé ou rôle" label="Rechercher un compte" />
              <div className="ml-auto">
                <IconButton icon={RefreshCw} label="Actualiser la liste" onClick={loadAccounts} />
              </div>
            </>
          }
          table={accountsTable}
          columns={[
            { label: 'E-mail', sort: 'email' },
            { label: 'Employé lié', sort: 'employee' },
            { label: 'Rôles', sort: 'roles' },
            { label: 'Statut', sort: 'status' },
            { label: 'Créé le', sort: 'created' },
          ]}
          loading={accountsLoading}
          empty={
            accountsError ? (
              <EmptyState title="Comptes indisponibles" body={accountsError} action={<Button variant="secondary" onClick={loadAccounts}>Réessayer</Button>} />
            ) : query ? (
              <EmptyState
                title="Aucun compte ne correspond"
                body="Essayez un autre e-mail ou rôle."
                action={<Button variant="secondary" onClick={() => setQuery('')}>Effacer la recherche</Button>}
              />
            ) : (
              <EmptyState
                title="Aucun compte"
                body="Créez un accès pour chaque collaborateur qui doit se connecter."
                action={<Button variant="secondary" icon={UserPlus} onClick={() => { setError(''); setSuccess(''); setDrawer('account'); }}>Créer un compte</Button>}
              />
            )
          }
        >
          {accountsTable.rows.map((acc) => (
            <tr key={acc.id} className={trCls}>
              <td className={`${tdCls} font-medium text-slate-900`}>{acc.email}</td>
              <td className={`${tdCls} text-slate-600`}>
                {acc.employeeName ? (
                  <>
                    {acc.employeeName} <span className="font-mono text-xs text-slate-400 ml-1">{acc.employeeMatricule}</span>
                  </>
                ) : (
                  <span className="text-slate-400">Compte autonome</span>
                )}
              </td>
              <td className={`${tdCls} text-slate-700`}>{acc.roles.map(roleDisplayName).join(', ')}</td>
              <td className={tdCls}>{acc.enabled ? <Badge tone="ok">Actif</Badge> : <Badge>Désactivé</Badge>}</td>
              <td className={`${tdCls} text-slate-500 whitespace-nowrap`}>{acc.createdAt ? date(acc.createdAt.slice(0, 10)) : '—'}</td>
            </tr>
          ))}
        </DataTable>
      ) : (
        <DataTable
          table={rolesTable}
          columns={[{ label: 'Rôle', sort: 'label' }, { label: 'Code', sort: 'code' }, { label: 'Type', sort: 'type' }, { label: 'Accès' }]}
        >
          {rolesTable.rows.map((r) => (
            <tr key={r.code} className={trCls}>
              <td className={tdCls}>
                <div className="font-medium text-slate-900">{r.label}</div>
                {r.description && <div className="text-xs text-slate-500">{r.description}</div>}
              </td>
              <td className={`${tdCls} font-mono text-slate-500 whitespace-nowrap`}>{r.code}</td>
              <td className={`${tdCls} text-slate-600`}>{r.systemRole ? 'Système' : 'Personnalisé'}</td>
              <td className={`${tdCls} text-slate-600`}>
                {r.systemRole ? 'Défini par l\'application' : r.grantedRoles?.length ? `Hérite de ${r.grantedRoles.map(roleDisplayName).join(', ')}` : 'Aucun accès hérité'}
              </td>
            </tr>
          ))}
        </DataTable>
      )}

      <SlideOver
        open={drawer === 'account'}
        title="Nouveau compte"
        description="L'utilisateur se connecte avec cet e-mail et ce mot de passe."
        onClose={() => setDrawer(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDrawer(null)}>Annuler</Button>
            <Button type="submit" form="account-form" disabled={loading}>{loading ? 'Création…' : 'Créer le compte'}</Button>
          </>
        }
      >
        <form id="account-form" onSubmit={handleSubmit} className="space-y-5">
          {error && <Notice tone="error">{error}</Notice>}
          <Field label="Employé lié" hint="Facultatif. Lier un employé lui donne accès à son espace personnel.">
            <select value={selectedEmployeeId} onChange={(e) => handleEmployeeSelect(e.target.value)} className={selectCls}>
              <option value="">Compte autonome</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>{emp.matricule} — {emp.firstName} {emp.lastName}</option>
              ))}
            </select>
          </Field>
          <Field label="E-mail de connexion" required>
            <input type="email" required autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
          </Field>
          <Field label="Mot de passe initial" required hint="8 caractères au moins. Communiquez-le à l'utilisateur par un canal sûr.">
            <input type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} />
          </Field>
          <fieldset>
            <legend className="text-sm font-medium text-slate-700 mb-1.5">Rôles</legend>
            <div className="rounded-lg border border-slate-200 divide-y divide-slate-200">
              {rolesList.map((r) => roleCheckbox(r, selectedRoles.includes(r.code), () => toggleRole(r.code)))}
            </div>
          </fieldset>
        </form>
      </SlideOver>

      <SlideOver
        open={drawer === 'role'}
        title="Nouveau rôle"
        description="Le rôle donne exactement les accès des rôles système cochés."
        onClose={() => setDrawer(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDrawer(null)}>Annuler</Button>
            <Button type="submit" form="role-form" disabled={roleLoading}>{roleLoading ? 'Création…' : 'Créer le rôle'}</Button>
          </>
        }
      >
        <form id="role-form" onSubmit={handleCreateRole} className="space-y-5">
          {error && <Notice tone="error">{error}</Notice>}
          <Field label="Code" required hint="Lettres majuscules et tirets bas, par exemple AUDITOR.">
            <input required value={roleCode} onChange={(e) => setRoleCode(e.target.value)} className={`${inputCls} font-mono`} />
          </Field>
          <Field label="Intitulé" required>
            <input required placeholder="Auditeur interne" value={roleLabel} onChange={(e) => setRoleLabel(e.target.value)} className={inputCls} />
          </Field>
          <Field label="Description">
            <input value={roleDesc} onChange={(e) => setRoleDesc(e.target.value)} className={inputCls} />
          </Field>
          <fieldset>
            <legend className="text-sm font-medium text-slate-700 mb-1.5">Accès hérités</legend>
            <div className="rounded-lg border border-slate-200 divide-y divide-slate-200">
              {systemRoles.map((r) => roleCheckbox(r, roleGranted.includes(r.code as RoleName), () => toggleGranted(r.code as RoleName)))}
            </div>
          </fieldset>
        </form>
      </SlideOver>
    </Page>
  );
}
