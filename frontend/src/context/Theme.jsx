import { createContext, useContext, useState } from 'react';

const Ctx = createContext(null);
export const useTheme = () => useContext(Ctx);

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
  const change = (next) => {
    document.documentElement.dataset.theme = next;
    localStorage.setItem('doorbook-theme', next);
    setTheme(next);
  };
  return <Ctx.Provider value={{ theme, setTheme: change, toggle: () => change(theme === 'dark' ? 'light' : 'dark') }}>{children}</Ctx.Provider>;
}
