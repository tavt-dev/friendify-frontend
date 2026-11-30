import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const usersPath = process.env.FRIENDIFY_TEST_USERS || '../../../friendify/.run/test-users.json';
let users;
let friendProfile;
let api;
let createdFriendship = false;
const headers = user => ({ Authorization: `Bearer ${user.token}` });

test.beforeAll(async ({ playwright }) => {
  users = JSON.parse(readFileSync(new URL(usersPath, import.meta.url), 'utf8'));
  api = await playwright.request.newContext({ baseURL: 'http://localhost:8080/api/v1' });
  const response = await api.get(`/api/v1/profile/users/${users[1].id}`, { headers: headers(users[0]) });
  expect(response.ok()).toBe(true);
  friendProfile = (await response.json()).result;
  expect(friendProfile.id).not.toBe(users[1].id);
  const status = await api.get(`/api/v1/social/friendships/status/${users[1].id}`, { headers: headers(users[0]) });
  const relationship = (await status.json()).result;
  if (relationship === 'NONE') {
    expect((await api.post(`/api/v1/social/friendships/${users[1].id}`, { headers: headers(users[0]) })).ok()).toBe(true);
    expect((await api.post(`/api/v1/social/friendships/${users[0].id}/accept`, { headers: headers(users[1]) })).ok()).toBe(true);
    createdFriendship = true;
  }
});

test.afterAll(async () => {
  if (createdFriendship) await api.delete(`/api/v1/social/friendships/${users[1].id}`, { headers: headers(users[0]) });
  await api?.dispose();
});

test.beforeEach(async ({ page }) => {
  await page.addInitScript(token => localStorage.setItem('accessToken', token), users[0].token);
});

test('search result opens the account profile instead of the profile row ID', async ({ page }) => {
  const failures = [];
  page.on('response', response => {
    if (response.url().includes('/api/v1/profile/users/') && response.status() >= 400) failures.push(response.status());
  });
  await page.goto(`/search?q=${encodeURIComponent(users[1].username)}`);
  await page.getByText(`@${users[1].username}`, { exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/profile/${users[1].id}$`));
  await expect(page.locator('main').getByText(`@${users[1].username}`, { exact: true })).toBeVisible();
  expect(failures).toEqual([]);
});

test('own profile lists real friend names and links to their account IDs', async ({ page }) => {
  await page.goto('/profile');
  await expect(page.locator('main').getByText(`@${users[0].username}`, { exact: true })).toBeVisible();
  const friendName = `${friendProfile.lastName} ${friendProfile.firstName}`;
  const friend = page.getByRole('link', { name: `Xem trang cá nhân của ${friendName}` });
  await expect(friend).toHaveAttribute('href', `/profile/${users[1].id}`);
  await friend.click();
  await expect(page.locator('main').getByText(`@${users[1].username}`, { exact: true })).toBeVisible();
});

test('missing profile ends loading and shows a useful error', async ({ page }) => {
  let profileRequests = 0;
  page.on('request', request => { if (request.url().endsWith('/profile/users/missing-profile-for-regression')) profileRequests++; });
  await page.goto('/profile/missing-profile-for-regression');
  await expect(page.getByRole('alert')).toContainText('Không tìm thấy người dùng này');
  await expect(page.locator('main').getByRole('progressbar')).toHaveCount(0);
  expect(profileRequests).toBeLessThanOrEqual(2);
  await page.getByRole('button', { name: 'Về trang chủ' }).click();
  await expect(page.getByRole('button', { name: 'add', exact: true })).toBeVisible();
});

test('profile service failure does not leave an infinite spinner', async ({ page }) => {
  await page.route(`**/api/v1/profile/users/${users[1].id}`, route => route.fulfill({
    status: 503, contentType: 'application/json', body: JSON.stringify({ code: 9999, message: 'Dịch vụ tạm thời gián đoạn' }),
  }));
  await page.goto(`/profile/${users[1].id}`);
  await expect(page.getByRole('alert')).toContainText('Dịch vụ tạm thời gián đoạn');
  await expect(page.locator('main').getByRole('progressbar')).toHaveCount(0);
});
