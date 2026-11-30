import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { apiFetch } from '../src/services/apiHelper';
import * as friends from '../src/services/friendService';
import * as posts from '../src/services/postService';
import * as chat from '../src/services/chatService';
import * as identity from '../src/services/identityService';
import * as users from '../src/services/userService';
import * as files from '../src/services/fileService';
import * as saved from '../src/services/savedService';
import { getApiUrl } from '../src/config/apiConfig';

let storage;
beforeEach(() => {
  storage = new Map([['accessToken', 'test-token']]);
  vi.stubGlobal('localStorage', { getItem: key => storage.get(key) || null,
    setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) });
  vi.stubGlobal('window', { dispatchEvent: vi.fn() });
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ code: 1000, result: {} }),
    { status: 200, headers: { 'Content-Type': 'application/json' } })));
});
afterEach(() => vi.unstubAllGlobals());
const request = () => fetch.mock.calls.at(-1);

describe('gateway and HTTP behavior', () => {
  it('prefixes API endpoints exactly once', () => {
    expect(getApiUrl('/post/feed')).toBe('/api/v1/post/feed');
    expect(getApiUrl('/api/v1/post/feed')).toBe('/api/v1/post/feed');
    expect(getApiUrl('https://example.com/api')).toBe('https://example.com/api');
  });
  it('adds bearer authorization and preserves multipart boundaries', async () => {
    const body = new FormData(); body.append('content', 'Hello');
    await apiFetch('/post/create', { method: 'POST', body });
    expect(request()[1].headers.Authorization).toBe('Bearer test-token');
    expect(request()[1].headers['Content-Type']).toBeUndefined();
    expect(request()[1].body).toBe(body);
  });
  it('preserves server status/message for UI error handling', async () => {
    fetch.mockResolvedValue(new Response(JSON.stringify({ code: 1205, message: 'Wrong password' }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }));
    await expect(apiFetch('/identity/users/change-password')).rejects.toMatchObject({ response: {
      status: 400, data: { code: 1205, message: 'Wrong password' } } });
  });
  it('clears an expired session when the backend returns 401', async () => {
    fetch.mockResolvedValue(new Response('{"message":"Unauthenticated"}',
      { status: 401, headers: { 'Content-Type': 'application/json' } }));
    await expect(apiFetch('/profile/users/my-profile')).rejects.toMatchObject({ response: { status: 401 } });
    expect(storage.has('accessToken')).toBe(false);
    expect(window.dispatchEvent).toHaveBeenCalledTimes(1);
  });
  it('handles 204 and optional missing profiles', async () => {
    fetch.mockResolvedValueOnce(new Response(null, { status: 204 }));
    expect(await apiFetch('/post/id', { method: 'DELETE' })).toEqual({ data: {}, status: 204 });
    fetch.mockResolvedValueOnce(new Response(null, { status: 404 }));
    expect(await users.getUserProfileById('missing')).toEqual({ data: null, status: 404 });
  });
});

describe('FE/BE integration regressions', () => {
  it('uses suggested endpoint and limit parameter', async () => {
    await friends.getFriendSuggestions(1, 9);
    expect(request()[0]).toBe('/api/v1/social/friendships/suggested?limit=9');
  });
  it('cancels outgoing requests without calling remove-friend', async () => {
    await friends.cancelFriendRequest('other-user');
    expect(request()[0]).toBe('/api/v1/social/friendships/other-user/cancel');
    expect(request()[1].method).toBe('DELETE');
  });
  it('sends an array when promoting a chat participant', async () => {
    await chat.promoteToAdmin('conversation', 'other-user');
    expect(JSON.parse(request()[1].body)).toEqual({ participantIds: ['other-user'] });
  });
  it('preserves significant password whitespace and sends one request on invalid old password', async () => {
    fetch.mockResolvedValue(new Response(JSON.stringify({ message: 'Wrong password' }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }));
    await expect(identity.changePassword(' old password ', ' new password ')).rejects.toBeDefined();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(JSON.parse(request()[1].body)).toEqual({ oldPassword: ' old password ', newPassword: ' new password ' });
  });
  it('keeps identity user ID distinct from profile ID', async () => {
    fetch.mockResolvedValueOnce(new Response(JSON.stringify({ result: { id: 'identity-id', roles: [{ name: 'USER' }] } })));
    fetch.mockResolvedValueOnce(new Response(JSON.stringify({ result: { id: 'profile-id', userId: 'identity-id', avatar: 'avatar.jpg' } })));
    const result = (await users.getMyInfo()).data.result;
    expect(result).toMatchObject({ id: 'identity-id', userId: 'identity-id', profileId: 'profile-id', avatar: 'avatar.jpg', roles: [{ name: 'USER' }] });
  });
  it('sends explicit empty content when clearing an image post caption', async () => {
    await posts.updatePost('post-id', { content: '', privacy: 'PRIVATE' });
    expect(request()[1].body.get('content')).toBe('');
  });
  it('reads Cloudinary secureUrl for single and multiple uploads', async () => {
    const file = new File(['image'], 'test.png', { type: 'image/png' });
    fetch.mockResolvedValueOnce(new Response(JSON.stringify({ secureUrl: 'https://cdn.example/a.png' })));
    expect(await files.uploadImageAndGetUrl(file, 'POST', 'owner')).toBe('https://cdn.example/a.png');
    fetch.mockResolvedValueOnce(new Response(JSON.stringify([{ secureUrl: 'https://cdn.example/b.png' }])));
    expect(await files.uploadMultipleImagesAndGetUrls([file], 'POST', 'owner')).toEqual(['https://cdn.example/b.png']);
  });
  it('maps saved item adapters to supported post endpoints', async () => {
    await saved.getSavedItems({ page: 2, size: 5 });
    expect(request()[0]).toBe('/api/v1/post/saved-posts?page=2&size=5');
    await saved.addSavedItem('p'); expect(request()[0]).toBe('/api/v1/post/save/p');
    await saved.removeSavedItem('p'); expect(request()[0]).toBe('/api/v1/post/unsave/p');
  });
  it('revokes the backend token and clears local login immediately', async () => {
    await identity.logOut();
    expect(storage.has('accessToken')).toBe(false);
    expect(request()[0]).toBe('/api/v1/identity/auth/logout');
    expect(JSON.parse(request()[1].body)).toEqual({ token: 'test-token' });
  });
});
