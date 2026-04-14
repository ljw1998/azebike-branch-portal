export const hasPermission = (user, permission) => {
  if (!user) return false;
  if (isBranchOwner(user)) return true;
  if (!user.permissions) return false;
  return user.permissions.includes(permission);
};

export const hasAnyPermission = (user, permissions) => {
  if (!user) return false;
  if (isBranchOwner(user)) return true;
  if (!user.permissions) return false;
  return permissions.some((perm) => user.permissions.includes(perm));
};

export const hasAllPermissions = (user, permissions) => {
  if (!user) return false;
  if (isBranchOwner(user)) return true;
  if (!user.permissions) return false;
  return permissions.every((perm) => user.permissions.includes(perm));
};

export const hasRole = (user, roleSlug) => {
  if (!user || !user.roles) return false;
  return user.roles.includes(roleSlug);
};

export const isBranchOwner = (user) => hasRole(user, 'branch_owner');
