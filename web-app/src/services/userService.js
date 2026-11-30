import { API_ENDPOINTS } from "../config/apiConfig";
import { apiFetch } from "./apiHelper";

/**
 * Get current user's profile information
 * Merges data from both identity service (for roles) and profile service (for avatar, background, etc.)
 * @returns {Promise<{data: any, status: number}>}
 */
export const getMyInfo = async () => {
  try {
    // Get user info with roles from identity service
    const identityResponse = await apiFetch(API_ENDPOINTS.IDENTITY.MY_INFO);
    const identityData = identityResponse?.data?.result || identityResponse?.data || identityResponse?.result;
    
    // Get profile info (avatar, background, etc.) from profile service
    const profileResponse = await apiFetch(API_ENDPOINTS.USER.MY_PROFILE);
    const profileData = profileResponse?.data?.result || profileResponse?.data || profileResponse?.result;
    
    // Merge both responses - identity data takes priority for user fields, profile for media fields
    const mergedData = {
      ...identityData,
      ...profileData,
      id: identityData.id,
      userId: identityData.id,
      profileId: profileData?.id,
      // Ensure roles from identity are preserved
      roles: identityData?.roles || profileData?.roles,
      // Ensure profile media fields are preserved
      avatar: profileData?.avatar || identityData?.avatar,
      backgroundImage: profileData?.backgroundImage || profileData?.coverImage || identityData?.backgroundImage,
      coverImage: profileData?.coverImage || profileData?.backgroundImage || identityData?.coverImage,
    };
    
    return {
      ...identityResponse,
      data: {
        ...identityResponse?.data,
        result: mergedData
      }
    };
  } catch (error) {
    // If profile service fails, fallback to identity service only
    console.warn('[getMyInfo] Profile service failed, using identity service only:', error);
    return await apiFetch(API_ENDPOINTS.IDENTITY.MY_INFO);
  }
};

/**
 * Update user profile
 * @param {Object} profileData - Profile data to update
 * @returns {Promise<{data: any, status: number}>}
 */
export const updateProfile = async (profileData) => {
  return await apiFetch(API_ENDPOINTS.USER.UPDATE_PROFILE, {
    method: 'PUT',
    body: JSON.stringify(profileData),
  });
};

/**
 * Upload avatar image
 * @param {FormData} formData - FormData containing the image file
 * @returns {Promise<{data: any, status: number}>}
 */
export const uploadAvatar = async (formData) => {
  return await apiFetch(API_ENDPOINTS.USER.UPDATE_AVATAR, {
    method: 'PUT',
    body: formData,
  });
};

/**
 * Upload background/cover image
 * @param {FormData} formData - FormData containing the image file
 * @returns {Promise<{data: any, status: number}>}
 */
export const uploadBackground = async (formData) => {
  return apiFetch(API_ENDPOINTS.USER.UPDATE_BACKGROUND, {
    method: 'PUT',
    body: formData,
  });
};

/**
 * Search users
 * @param {string} keyword - Search keyword
 * @returns {Promise<{data: any, status: number}>}
 */
export const search = async (keyword) => {
  return await apiFetch(API_ENDPOINTS.USER.SEARCH, {
    method: 'POST',
    body: JSON.stringify({ keyword }),
  });
};

/**
 * Get user profile by ID
 * @param {string} userId - User ID
 * @param {boolean} suppress404 - If true, suppress 404 errors (default: true)
 * @returns {Promise<{data: any, status: number}>}
 */
export const getUserProfileById = async (userId, suppress404 = true) => {
  if (!userId) {
    throw { response: { status: 400, data: { message: 'User ID is required' } } };
  }

  try {
    const endpoint = API_ENDPOINTS.USER.GET_PROFILE.replace(':id', encodeURIComponent(String(userId).trim()));
    return await apiFetch(endpoint, { suppress404 });
  } catch (error) {
    // If 404 and not suppressed, return empty data instead of throwing
    if (error?.response?.status === 404) {
      return { data: null, status: 404 };
    }
    // Re-throw other errors
    throw error;
  }
};

/**
 * Get all users (Admin only)
 * @returns {Promise<{data: any, status: number}>}
 */
export const getAllUsers = async () => {
  return await apiFetch(API_ENDPOINTS.IDENTITY.GET_ALL_USERS);
};

/**
 * Get user by ID (Admin only)
 * @param {string} userId - User ID
 * @returns {Promise<{data: any, status: number}>}
 */
export const getUserById = async (userId) => {
  if (!userId) {
    throw { response: { status: 400, data: { message: 'User ID is required' } } };
  }
  const endpoint = API_ENDPOINTS.IDENTITY.GET_USER_BY_ID.replace(':id', encodeURIComponent(String(userId).trim()));
  return await apiFetch(endpoint, { suppress404: false });
};

/**
 * Update user (Admin only)
 * @param {string} userId - User ID
 * @param {Object} userData - User data to update
 * @returns {Promise<{data: any, status: number}>}
 */
export const updateUser = async (userId, userData) => {
  if (!userId) {
    throw { response: { status: 400, data: { message: 'User ID is required' } } };
  }
  const endpoint = API_ENDPOINTS.IDENTITY.UPDATE_USER.replace(':id', encodeURIComponent(String(userId).trim()));
  
  return await apiFetch(endpoint, {
    method: 'PUT',
    body: JSON.stringify(userData),
  });
};

/**
 * Delete user (Admin only - soft delete by setting isActive = false)
 * @param {string} userId - User ID
 * @returns {Promise<{data: any, status: number}>}
 */
export const deleteUser = async (userId) => {
  if (!userId) {
    throw { response: { status: 400, data: { message: 'User ID is required' } } };
  }
  const endpoint = API_ENDPOINTS.IDENTITY.DELETE_USER.replace(':id', encodeURIComponent(String(userId).trim()));
  
  return await apiFetch(endpoint, {
    method: 'DELETE',
  });
};

/**
 * Activate user (Admin only - set isActive = true)
 * Note: This requires backend to support isActive in UserUpdateRequest
 * @param {string} userId - User ID
 * @returns {Promise<{data: any, status: number}>}
 */
export const activateUser = async (userId) => {
  if (!userId) {
    throw { response: { status: 400, data: { message: 'User ID is required' } } };
  }
  // Try to update user with isActive = true
  // Note: Backend UserUpdateRequest may not support isActive field
  // If this doesn't work, backend needs to add isActive to UserUpdateRequest
  const endpoint = API_ENDPOINTS.IDENTITY.UPDATE_USER.replace(':id', encodeURIComponent(String(userId).trim()));
  
  // Get current user first to preserve other fields
  try {
    const currentUser = await getUserById(userId);
    const userData = currentUser?.data?.result || currentUser?.data || currentUser?.result;
    
    return await apiFetch(endpoint, {
      method: 'PUT',
      body: JSON.stringify({ 
        ...(userData?.email && { email: userData.email }),
        ...(userData?.roles && { roles: userData.roles.map(r => typeof r === 'string' ? r : r.name || r.id) }),
        isActive: true // Try to send isActive, backend may ignore if not supported
      }),
    });
  } catch (error) {
    // If getUserById fails, just try with isActive
    return await apiFetch(endpoint, {
      method: 'PUT',
      body: JSON.stringify({ isActive: true }),
    });
  }
};

/**
 * Deactivate user (Admin only - set isActive = false)
 * Uses deleteUser endpoint which sets isActive = false
 * @param {string} userId - User ID
 * @returns {Promise<{data: any, status: number}>}
 */
export const deactivateUser = async (userId) => {
  if (!userId) {
    throw { response: { status: 400, data: { message: 'User ID is required' } } };
  }
  // Use deleteUser endpoint which sets isActive = false
  return await deleteUser(userId);
};

/**
 * Get all roles (Admin only)
 * @returns {Promise<{data: any, status: number}>}
 */
export const getAllRoles = async () => {
  const endpoint = API_ENDPOINTS.IDENTITY.GET_ALL_ROLES || '/identity/roles';
  return await apiFetch(endpoint);
};