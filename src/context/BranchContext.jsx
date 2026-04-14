import { createContext, useContext, useState, useEffect } from 'react';
import { useAuth } from './AuthContext';
import { setClientBranchId } from '../api/client';

const STORAGE_KEY = 'az_branch_selected_branch_id';
const BranchContext = createContext(null);

export function BranchProvider({ children }) {
  const { user } = useAuth();

  // Read stored branch, treating literal "null"/"undefined" as absent.
  const readStored = () => {
    const v = localStorage.getItem(STORAGE_KEY);
    return v && v !== 'null' && v !== 'undefined' ? v : null;
  };

  // Initialize from localStorage, fallback to user's primary branch
  const [selectedBranchId, setSelectedBranchId] = useState(readStored);

  // On user load: validate stored branch, fallback to primary
  useEffect(() => {
    if (!user?.branchIds) return;

    const stored = readStored();
    if (stored && user.branchIds.includes(stored)) {
      // Stored branch is valid — use it
      setSelectedBranchId(stored);
      setClientBranchId(stored);
    } else {
      // No stored branch or invalid — use primary
      const primary = user.primaryBranchId || null;
      setSelectedBranchId(primary);
      setClientBranchId(primary);
      if (primary) {
        localStorage.setItem(STORAGE_KEY, primary);
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    }
  }, [user?.branchIds, user?.primaryBranchId]);

  const selectedBranch = user?.branches?.find((b) => b.id === selectedBranchId) || null;

  const switchBranch = (branchId) => {
    if (user?.branchIds?.includes(branchId)) {
      localStorage.setItem(STORAGE_KEY, branchId);
      setSelectedBranchId(branchId);
      setClientBranchId(branchId);
      window.location.reload();
    }
  };

  return (
    <BranchContext.Provider value={{ selectedBranchId, selectedBranch, switchBranch }}>
      {children}
    </BranchContext.Provider>
  );
}

export function useBranch() {
  const ctx = useContext(BranchContext);
  if (!ctx) throw new Error('useBranch must be used within BranchProvider');
  return ctx;
}
