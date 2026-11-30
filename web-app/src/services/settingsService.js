import { getMyInfo, updateProfile } from './userService';
export { changePassword } from './identityService';
export const getSettings = getMyInfo;
export const updateSettings = (section, settingsData) => {
  if (section !== 'profile') throw new Error('Only profile settings are supported by the backend');
  return updateProfile(settingsData);
};
export const deleteAccount = () => {
  throw new Error('Self-service account deletion is not supported by the backend');
};
