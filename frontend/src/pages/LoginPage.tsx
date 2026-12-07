import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { BrandMark } from '../components/ui';

const facts = [
  { title: 'Paie marocaine', body: 'Brut, CNSS, AMO et IR calculés pour chaque bulletin, avec le PDF prêt à remettre.' },
  { title: 'Congés en deux étapes', body: "Avis du manager direct, puis validation RH. Le dimanche n'est pas décompté." },
  { title: 'Accès par rôle', body: 'Chacun voit ce qui le concerne : son équipe, la paie ou l\'administration.' },
];

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      await login(email, password);
      navigate('/', { replace: true });
    } catch (err: any) {
      setError(err.response?.data?.message || 'E-mail ou mot de passe incorrect.');
    } finally {
      setLoading(false);
    }
  }

  const inputCls =
    'w-full h-11 px-3.5 rounded-lg border border-slate-300 text-base text-slate-900';

  return (
    <div className="min-h-screen grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] bg-slate-50">
      {/* Brand panel: text only, wide screens only. */}
      <aside className="hidden lg:flex flex-col justify-between p-12 text-white" style={{ background: 'var(--brand)' }}>
        <div className="flex items-center gap-3">
          <BrandMark className="w-9 h-9 text-white" />
          <div className="leading-tight">
            <div className="text-base font-semibold">ERP · SIRH</div>
            <div className="text-sm text-white/70">Ressources humaines</div>
          </div>
        </div>
        <div className="max-w-md">
          <p className="text-2xl font-semibold">Les fiches, les congés et la paie de vos collaborateurs, au même endroit.</p>
          <dl className="mt-10 space-y-6">
            {facts.map((f) => (
              <div key={f.title} className="border-l border-white/20 pl-4">
                <dt className="text-sm font-medium">{f.title}</dt>
                <dd className="text-sm text-white/70 mt-1">{f.body}</dd>
              </div>
            ))}
          </dl>
        </div>
        <p className="text-xs text-white/60">Paie conforme CNSS, AMO et IR · Maroc</p>
      </aside>

      <main className="flex flex-col items-center justify-center px-6 py-12">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center text-center lg:items-start lg:text-left mb-8">
          <BrandMark className="w-12 h-12 mb-4 text-indigo-800 lg:hidden" />
          <h1 className="text-2xl font-semibold text-slate-900">Connexion à ERP · SIRH</h1>
          <p className="text-sm text-slate-500 mt-2">Gestion des ressources humaines et de la paie</p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="bg-white border border-slate-200 rounded-xl shadow-xs p-8 space-y-5"
        >
          <div>
            <label htmlFor="login-email" className="block text-sm font-medium text-slate-700 mb-1.5">
              Adresse e-mail
            </label>
            <input
              id="login-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nom@entreprise.ma"
              autoComplete="username"
              required
              className={inputCls}
            />
          </div>

          <div>
            <div className="flex items-baseline justify-between mb-1.5">
              <label htmlFor="login-password" className="block text-sm font-medium text-slate-700">
                Mot de passe
              </label>
              <button
                type="button"
                className="text-sm text-indigo-600 hover:underline cursor-pointer"
                onClick={() => {
                  setError('');
                  setInfo('Contactez votre administrateur SIRH pour réinitialiser votre mot de passe.');
                }}
              >
                Mot de passe oublié ?
              </button>
            </div>
            <div className="relative">
              <input
                id="login-password"
                type={show ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
                className={`${inputCls} pr-11`}
              />
              <button
                type="button"
                onClick={() => setShow(!show)}
                aria-label={show ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                className="absolute right-1 top-1 w-9 h-9 grid place-items-center rounded-md text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div role="alert" className="px-3.5 py-3 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-700">
              {error}
            </div>
          )}
          {info && (
            <div className="px-3.5 py-3 rounded-lg bg-slate-100 text-sm text-slate-600">{info}</div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full h-11 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-base font-medium cursor-pointer"
          >
            {loading ? 'Connexion…' : 'Se connecter'}
          </button>
        </form>

        <p className="text-xs text-slate-500 text-center mt-8 lg:hidden">
          Paie conforme CNSS, AMO et IR · Maroc
        </p>
      </div>
      </main>
    </div>
  );
}
