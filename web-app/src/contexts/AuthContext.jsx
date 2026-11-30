import { createContext, useContext, useEffect, useState } from 'react';
import { websocketService } from '../services/websocketService';
import { logIn, logOut, registerAccount } from '../services/identityService';
import { getToken, KEY_TOKEN, TOKEN_CHANGED_EVENT } from '../services/localStorageService';

const AuthContext = createContext(null);
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};

export function AuthProvider({ children }) {
  const [token, setToken] = useState(getToken);
  useEffect(() => {
    const sync = () => {
      const current = getToken();
      if (!current) websocketService.disconnect();
      setToken(current);
    };
    const onStorage = event => {
      if (event.key === KEY_TOKEN || event.key === null) sync();
    };
    window.addEventListener(TOKEN_CHANGED_EVENT, sync);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(TOKEN_CHANGED_EVENT, sync);
      window.removeEventListener('storage', onStorage);
    };
  }, []);
  return <AuthContext.Provider value={{ token, loading: false, login: logIn,
    register: registerAccount, logout: logOut, isAuthenticated: Boolean(token) }}>
    {children}
  </AuthContext.Provider>;
}
