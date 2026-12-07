export type ThemeChoice = 'light' | 'dark' | 'system';

const KEY = 'sirh-theme';
const media = () => window.matchMedia('(prefers-color-scheme: dark)');

export function getTheme(): ThemeChoice {
  const saved = localStorage.getItem(KEY);
  return saved === 'light' || saved === 'dark' ? saved : 'system';
}

export function applyTheme(choice: ThemeChoice = getTheme()) {
  const dark = choice === 'dark' || (choice === 'system' && media().matches);
  document.documentElement.classList.toggle('dark', dark);
}

export function setTheme(choice: ThemeChoice) {
  if (choice === 'system') localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, choice);
  applyTheme(choice);
}

export function watchSystemTheme() {
  media().addEventListener('change', () => {
    if (getTheme() === 'system') applyTheme('system');
  });
}
