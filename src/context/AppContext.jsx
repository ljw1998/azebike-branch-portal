import { createContext, useContext, useReducer, useState, useEffect, useCallback } from 'react';
import { MODULES } from '../utils/constants';

const MOBILE_BREAKPOINT = 768;

const initialState = {
  activeModule: MODULES.DASHBOARD,
  sidebarCollapsed: false,
  mobileDrawerOpen: false,
};

function appReducer(state, action) {
  switch (action.type) {
    case 'SET_ACTIVE_MODULE':
      return { ...state, activeModule: action.payload, mobileDrawerOpen: false };
    case 'TOGGLE_SIDEBAR':
      return { ...state, sidebarCollapsed: !state.sidebarCollapsed };
    case 'SET_MOBILE_DRAWER_OPEN':
      return { ...state, mobileDrawerOpen: action.payload };
    default:
      return state;
  }
}

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [state, dispatch] = useReducer(appReducer, initialState);
  const [isMobile, setIsMobile] = useState(window.innerWidth < MOBILE_BREAKPOINT);

  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth < MOBILE_BREAKPOINT;
      setIsMobile(mobile);
      if (!mobile && state.mobileDrawerOpen) {
        dispatch({ type: 'SET_MOBILE_DRAWER_OPEN', payload: false });
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [state.mobileDrawerOpen]);

  const setActiveModule = useCallback((module) => {
    dispatch({ type: 'SET_ACTIVE_MODULE', payload: module });
  }, []);

  const toggleSidebar = useCallback(() => {
    dispatch({ type: 'TOGGLE_SIDEBAR' });
  }, []);

  const toggleMobileDrawer = useCallback(() => {
    dispatch({ type: 'SET_MOBILE_DRAWER_OPEN', payload: !state.mobileDrawerOpen });
  }, [state.mobileDrawerOpen]);

  const setMobileDrawerOpen = useCallback((open) => {
    dispatch({ type: 'SET_MOBILE_DRAWER_OPEN', payload: open });
  }, []);

  return (
    <AppContext.Provider
      value={{
        ...state,
        isMobile,
        setActiveModule,
        toggleSidebar,
        toggleMobileDrawer,
        setMobileDrawerOpen,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used within AppProvider');
  return context;
}
