import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const usersPath = process.env.FRIENDIFY_TEST_USERS || '../../../friendify/.run/test-users.json';
let users;
let api;
const created = new Set();
const headers = user => ({ Authorization: `Bearer ${user.token}` });
const prefix = '/api/v1';
async function request(method, path, user, data) {
  const response = await api[method](prefix + path, { headers: headers(user), data });
  expect(response.ok(), `${method} ${path}: ${await response.text()}`).toBe(true);
  return (await response.json()).result;
}
test.beforeAll(async ({ playwright }) => {
  users = JSON.parse(readFileSync(new URL(usersPath, import.meta.url), 'utf8'));
  api = await playwright.request.newContext({ baseURL: 'http://localhost:8080' });
});
test.afterAll(async () => {
  for (const id of created) await request('delete', `/chat/conversations/${id}`, users[0]);
  await api?.dispose();
});
async function openChat(browser, user, name, delayHistory = false) {
  const context = await browser.newContext();
  await context.addInitScript(token => localStorage.setItem('accessToken', token), user.token);
  const page = await context.newPage();
  let releaseHistory = () => {};
  let historyCaptured = Promise.resolve();
  if (delayHistory) {
    let capture;
    historyCaptured = new Promise(resolve => { capture = resolve; });
    const gate = new Promise(resolve => { releaseHistory = resolve; });
    await page.route('**/api/v1/chat/messages/paginated?**', async route => {
      const response = await route.fetch();
      capture();
      await gate;
      await route.fulfill({ response });
    });
  }
  await page.goto('/chat');
  await page.getByText(name, { exact: true }).first().click();
  await expect(page.getByPlaceholder('Type a message')).toBeVisible();
  await expect(page.getByRole('status', { name: 'Chat đã kết nối' })).toBeVisible();
  await historyCaptured;
  return { context, page, releaseHistory };
}

test('two sessions exchange messages, receive edits/deletes, and retain the latest preview', async ({ browser }) => {
  test.setTimeout(90000);
  const name = `Chat regression ${Date.now()}`;
  const conversation = await request('post', '/chat/conversations', users[0], {
    typeConversation: 'GROUP', participantIds: [users[1].id], conversationName: name,
  });
  created.add(conversation.id);
  // More than ten received messages catches incomplete read-receipt batches.
  for (let index = 0; index < 12; index++) await request('post', '/chat/messages', users[1], {
    conversationId: conversation.id, message: `Earlier received message ${index}`,
  });
  const failures = [];
  const a = await openChat(browser, users[0], name);
  const b = await openChat(browser, users[1], name, true);
  for (const page of [a.page, b.page]) page.on('pageerror', error => failures.push(error.message));
  try {
    const first = `First message ${Date.now()}`;
    const second = `Second message ${Date.now()}`;
    for (const text of [first, second]) {
      await a.page.getByPlaceholder('Type a message').fill(text);
      await a.page.getByPlaceholder('Type a message').press('Enter');
    }
    for (const text of [first, second]) {
      await expect(a.page.getByRole('article', { name: 'Tin nhắn của bạn' }).filter({ hasText: text })).toHaveCount(1);
      await expect(b.page.getByRole('article', { name: 'Tin nhắn nhận được' }).filter({ hasText: text })).toHaveCount(1);
    }
    b.releaseHistory();
    await expect(b.page.getByRole('article').filter({ hasText: 'Earlier received message 0' })).toHaveCount(1);
    await expect(b.page.getByRole('article').filter({ hasText: first })).toHaveCount(1);
    await expect(a.page.getByText('Đang gửi', { exact: false })).toHaveCount(0);
    await expect.poll(async () => {
      const messages = await request('get', `/chat/messages?conversationId=${conversation.id}`, users[0]);
      return messages.length;
    }).toBe(14);
    const messages = await request('get', `/chat/messages?conversationId=${conversation.id}`, users[0]);
    const message = messages.find(item => item.message === second);
    await request('put', `/chat/messages/${message.id}`, users[0], { message: `${second} edited` });
    await expect(b.page.getByRole('article').filter({ hasText: `${second} edited` })).toHaveCount(1);
    await request('delete', `/chat/messages/${message.id}`, users[0]);
    await expect(a.page.locator(`[data-message-id="${message.id}"]`)).toHaveCount(0);
    await expect(b.page.locator(`[data-message-id="${message.id}"]`)).toHaveCount(0);
    const reply = `Reply ${Date.now()}`;
    await b.page.getByPlaceholder('Type a message').fill(reply);
    await b.page.getByPlaceholder('Type a message').press('Enter');
    await expect(a.page.getByRole('article', { name: 'Tin nhắn nhận được' }).filter({ hasText: reply })).toHaveCount(1);
    await expect(b.page.getByRole('article', { name: 'Tin nhắn của bạn' }).filter({ hasText: reply })).toHaveCount(1);
    await a.page.reload();
    await expect(a.page.getByText(reply, { exact: true })).toHaveCount(2); // sidebar and bubble
    const preview = await request('get', `/chat/conversations/${conversation.id}`, users[0]);
    expect(preview.lastMessage).toBe(reply);
    await expect.poll(() => request('get', `/chat/messages/unread-count?conversationId=${conversation.id}`, users[0])).toBe(0);
    // Navigate without reloading: the home widget must keep using the shared connection.
    await a.page.getByRole('button', { name: 'logo', exact: true }).click();
    await a.page.getByText(name, { exact: true }).click();
    const dialog = a.page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const widgetMessage = `From widget ${Date.now()}`;
    await dialog.getByPlaceholder('Nhập tin nhắn...').fill(widgetMessage);
    await dialog.getByPlaceholder('Nhập tin nhắn...').press('Enter');
    await expect(dialog.getByRole('article', { name: 'Tin nhắn của bạn' }).filter({ hasText: widgetMessage })).toHaveCount(1);
    await expect(b.page.getByRole('article', { name: 'Tin nhắn nhận được' }).filter({ hasText: widgetMessage })).toHaveCount(1);
    const widgetReply = `To widget ${Date.now()}`;
    await b.page.getByPlaceholder('Type a message').fill(widgetReply);
    await b.page.getByPlaceholder('Type a message').press('Enter');
    await expect(dialog.getByRole('article', { name: 'Tin nhắn nhận được' }).filter({ hasText: widgetReply })).toHaveCount(1);
    await dialog.getByRole('button', { name: 'Đóng cuộc trò chuyện' }).click();
    await expect(dialog).toHaveCount(0);
    expect(failures).toEqual([]);
  } finally { b.releaseHistory(); await a.context.close(); await b.context.close(); }
});
