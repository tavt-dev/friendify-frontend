import { getSavedPosts, savePost, unsavePost } from './postService';

export const getSavedItems = ({ page = 1, size = 10 } = {}) => getSavedPosts(page, size);
export const addSavedItem = savePost;
export const removeSavedItem = unsavePost;
