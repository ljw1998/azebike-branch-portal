import apiClient from './client';

export const getRoles = async (params) => {
  // Fetch branch-assignable roles from branch-users endpoint
  // The branch user form will filter by role_type='branch' and is_system_role=false
  return apiClient.get('/branch-users/roles', { params });
};
