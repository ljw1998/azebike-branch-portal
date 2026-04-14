import apiClient from './client';

// Cache branch data after first fetch from /auth/me
let _branchCache = null;

const loadBranches = async () => {
  if (_branchCache) return _branchCache;
  try {
    const res = await apiClient.get('/auth/me');
    const user = res.data || {};
    _branchCache = user.branches || [];
    return _branchCache;
  } catch {
    return [];
  }
};

export const branchesApi = {
  getBranches: async () => {
    const branches = await loadBranches();
    return { data: branches };
  },
  getBranch: async (id) => {
    const branches = await loadBranches();
    const branch = branches.find(b => b.id === id);
    return { data: branch || {} };
  },
};
