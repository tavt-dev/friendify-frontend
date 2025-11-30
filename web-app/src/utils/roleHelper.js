/**
 * Helper functions for role checking
 */

/**
 * Check if user has ADMIN role
 * @param {Object} user - User object
 * @returns {boolean}
 */
export const isAdmin = (user) => {
  if (!user) {
    console.log('[roleHelper] isAdmin: user is null/undefined');
    return false;
  }
  
  // Check multiple possible fields for roles
  const roles = user.roles || user.authorities || user.role || [];
  
  // If roles is a single string, convert to array
  const rolesArray = Array.isArray(roles) ? roles : (roles ? [roles] : []);
  
  console.log('[roleHelper] isAdmin - user:', user);
  console.log('[roleHelper] isAdmin - roles:', rolesArray);
  
  // Check if roles array contains ADMIN
  const isAdminUser = rolesArray.some(role => {
    const roleName = typeof role === 'string' ? role : (role?.name || role?.authority || role);
    const normalizedRole = String(roleName).toUpperCase().trim();
    const result = normalizedRole === 'ADMIN' || normalizedRole === 'ROLE_ADMIN';
    if (result) {
      console.log('[roleHelper] isAdmin - Found ADMIN role:', roleName);
    }
    return result;
  });
  
  console.log('[roleHelper] isAdmin - result:', isAdminUser);
  return isAdminUser;
};

/**
 * Check if user has a specific role
 * @param {Object} user - User object
 * @param {string} roleName - Role name to check
 * @returns {boolean}
 */
export const hasRole = (user, roleName) => {
  if (!user || !roleName) return false;
  
  const roles = user.roles || [];
  
  return roles.some(role => {
    const r = typeof role === 'string' ? role : role.name;
    return r === roleName || r === roleName.toUpperCase() || r === roleName.toLowerCase();
  });
};

/**
 * Get all roles of a user
 * @param {Object} user - User object
 * @returns {string[]}
 */
export const getUserRoles = (user) => {
  if (!user || !user.roles) return [];
  
  return user.roles.map(role => typeof role === 'string' ? role : role.name);
};

