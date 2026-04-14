import { createContext, useContext, useRef, useCallback } from 'react';

const NavigationGuardContext = createContext(null);

/**
 * Provides a navigation guard that pages (like OrderWizard / RepairWizard) can
 * register with. The sidebar and other navigation points check `confirmNavigation`
 * before calling `navigate()`.
 *
 * Works with <BrowserRouter> — no data-router requirement.
 */
export function NavigationGuardProvider({ children }) {
  // Store as ref so guard changes don't trigger re-renders of the whole tree
  const guardRef = useRef(null);

  const setGuard = useCallback((fn) => {
    guardRef.current = fn;
  }, []);

  const clearGuard = useCallback(() => {
    guardRef.current = null;
  }, []);

  /**
   * Call before navigating. Returns a Promise<boolean>.
   * If no guard is set, resolves true immediately.
   * If a guard is set, it calls the guard fn which should return a promise
   * that resolves true (proceed) or false (cancel).
   */
  const confirmNavigation = useCallback((targetPath) => {
    if (!guardRef.current) return Promise.resolve(true);
    return guardRef.current(targetPath);
  }, []);

  return (
    <NavigationGuardContext.Provider value={{ setGuard, clearGuard, confirmNavigation }}>
      {children}
    </NavigationGuardContext.Provider>
  );
}

export function useNavigationGuard() {
  return useContext(NavigationGuardContext);
}
