import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

// Run the backend integration tests first to create disposable test accounts.
const usersPath = process.env.FRIENDIFY_TEST_USERS || '../../../friendify/.run/test-users.json';
const origin = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:5173';
let users;
test.beforeAll(() => { users = JSON.parse(readFileSync(new URL(usersPath, import.meta.url), 'utf8')); });

async function authenticated(page, user = users[0]) {
  await page.addInitScript(token => localStorage.setItem('accessToken', token), user.token);
}

test('real login loads the home page with the identity ID', async ({ page }) => {
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto('/login');
  await page.getByLabel('Tên đăng nhập').fill(users[0].username);
  await page.getByLabel('Mật khẩu', { exact: true }).fill('FriendifyTest123!');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(origin + '/');
  await expect(page.getByRole('button', { name: 'add', exact: true })).toBeVisible();
  await expect(page.getByAltText('Friendify Logo')).toBeVisible();
  await expect.poll(() => page.getByAltText('Friendify Logo').evaluate(image => image.complete && image.naturalWidth > 0)).toBe(true);
  expect(errors).toEqual([]);
});

for (const path of ['/profile', '/friends', '/groups', '/saved', '/settings', '/search?q=API', '/chat']) {
  test(`authenticated page ${path} renders against the backend`, async ({ page }) => {
    const errors = []; const failed = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => {
      if (response.url().includes('/api/v1/') && response.status() >= 400) failed.push(`${response.status()} ${response.url()}`);
    });
    await authenticated(page);
    await page.goto(path);
    await expect(page.locator('main')).toBeVisible();
    await expect(page.locator('main')).not.toBeEmpty();
    await page.waitForLoadState('networkidle');
    expect(errors).toEqual([]);
    expect(failed).toEqual([]);
  });
}

test('a regular user is denied the admin page', async ({ page }) => {
  await authenticated(page);
  await page.goto('/admin');
  await expect(page).not.toHaveURL(/\/admin$/);
});

test('password reset route opens the actual email and OTP flow', async ({ page }) => {
  await page.goto('/reset-password');
  await expect(page.getByRole('textbox', { name: /email/i })).toBeVisible();
  await expect.poll(() => page.getByAltText('Friendify Logo').evaluate(image => image.complete && image.naturalWidth > 0)).toBe(true);
});

test('mobile home fits the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await authenticated(page);
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'add', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('SockJS/STOMP exchanges a persisted message through the gateway', async ({ page, request }) => {
  const a = users[0], b = users[1];
  const conversation = await request.post('http://localhost:8080/api/v1/chat/conversations', {
    headers: { Authorization: `Bearer ${a.token}` }, data: { typeConversation: 'DIRECT', participantIds: [b.id] },
  });
  expect(conversation.ok()).toBe(true);
  const cid = (await conversation.json()).result.id;
  await authenticated(page);
  await page.goto('/');
  const result = await page.evaluate(async ({ token, cid }) => {
    const [{ Client }, { default: SockJS }] = await Promise.all([import('/node_modules/.vite/deps/@stomp_stompjs.js'), import('/node_modules/.vite/deps/sockjs-client.js')]);
    return new Promise((resolve, reject) => {
      const client = new Client({ webSocketFactory: () => new SockJS('/api/v1/chat/ws'),
        connectHeaders: { Authorization: `Bearer ${token}` }, reconnectDelay: 0 });
      const timer = setTimeout(() => { client.deactivate(); reject(new Error('STOMP timed out')); }, 15000);
      client.onStompError = frame => { clearTimeout(timer); client.deactivate(); reject(new Error(frame.headers.message)); };
      client.onConnect = () => {
        client.subscribe(`/topic/conversation/${cid}`, message => {
          clearTimeout(timer); client.deactivate(); resolve(JSON.parse(message.body));
        });
        client.publish({ destination: '/app/chat.sendMessage',
          body: JSON.stringify({ conversationId: cid, message: 'Browser STOMP smoke message' }) });
      };
      client.activate();
    });
  }, { token: a.token, cid });
  expect(result.message).toBe('Browser STOMP smoke message');
  await request.delete(`http://localhost:8080/api/v1/chat/conversations/${cid}`, { headers: { Authorization: `Bearer ${a.token}` } });
});


test('create, edit and delete a private post through the UI', async ({ page, request }) => {
  await authenticated(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'add', exact: true }).click();
  const caption = 'UI smoke ' + Date.now();
  await page.getByPlaceholder('Bạn đang nghĩ gì?').fill(caption);
  await page.getByRole('combobox').last().click();
  await expect(page.getByRole('option', { name: /Bạn bè/ })).toHaveCount(0);
  await page.getByRole('option', { name: /Riêng tư/ }).click();
  const created = page.waitForResponse(response => response.url().endsWith('/post/create') && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Đăng', exact: true }).click();
  const response = await created;
  expect(response.ok()).toBe(true);
  const post = (await response.json()).result;
  expect(post.privacy).toBe('PRIVATE');
  const article = page.getByRole('article').filter({ hasText: caption });
  await expect(article).toBeVisible();
  await article.getByRole('button', { name: 'Tùy chọn', exact: true }).click();
  await page.getByRole('menuitem', { name: /Sửa bài viết/ }).click();
  await article.getByRole('textbox').fill(caption + ' edited');
  const updated = page.waitForResponse(response => response.url().includes(`/post/${post.id}/json`) && response.request().method() === 'PUT');
  await article.getByRole('button', { name: 'Lưu thay đổi' }).click();
  expect((await updated).ok()).toBe(true);
  await expect(article.getByText(caption + ' edited', { exact: true })).toBeVisible();
  const fromBackend = await request.get(`http://localhost:8080/api/v1/post/${post.id}`, { headers: { Authorization: `Bearer ${users[0].token}` } });
  expect((await fromBackend.json()).result.content).toBe(caption + ' edited');
  await article.getByRole('button', { name: 'Tùy chọn', exact: true }).click();
  await page.getByRole('menuitem', { name: /Xóa bài viết/ }).click();
  page.on('dialog', dialog => dialog.accept());
  const deleted = page.waitForResponse(response => response.url().endsWith(`/post/${post.id}`) && response.request().method() === 'DELETE');
  await page.getByRole('dialog').getByRole('button', { name: 'Xóa', exact: true }).click();
  expect((await deleted).ok()).toBe(true);
  await expect(page.getByRole('article').filter({ hasText: caption })).toHaveCount(0);
});

test('profile settings persist after a reload', async ({ page }) => {
  await authenticated(page);
  await page.goto('/settings');
  const city = 'UI city ' + Date.now();
  await expect(page.getByLabel('Thành phố', { exact: true })).toBeEnabled();
  await page.getByLabel('Thành phố', { exact: true }).fill(city);
  const saved = page.waitForResponse(response => response.url().endsWith('/profile/users/my-profile') && response.request().method() === 'PUT');
  await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
  expect((await saved).ok()).toBe(true);
  await expect(page.getByText('Đã lưu thông tin cá nhân!', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Thành phố', { exact: true })).toHaveValue(city);
});

test('protected routes redirect logged-out visitors to login', async ({ page }) => {
  for (const path of ['/', '/chat', '/groups', '/saved', '/settings']) {
    await page.goto(path);
    await expect(page).toHaveURL(origin + '/login');
    await expect(page.getByLabel('Tên đăng nhập')).toBeVisible();
  }
});
