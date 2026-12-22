// LMS-42: the demo seed is self-hosted. Browsing the seeded courses and playing every seeded video lesson
// makes no request to any non-local host. Run: npm run e2e
//
// The harness guard (helpers.cjs routeExternal) already fails any test that reaches an unstubbed external host;
// this file adds a positive check with a full request log, and NO stubs at all, so nothing external is allowed.
'use strict';
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, launchBrowser, newPage, assertNoPageErrors, loginAs, apiFromPage, closePage } = require('./helpers.cjs');

let srv, browser;
before(async () => { srv = await startServer(); browser = await launchBrowser(); });
after(async () => { await browser?.close(); await srv?.stop(); });

/** Page whose context logs the URL of every request it makes (including media and aborted ones). */
async function loggedPage() {
  const page = await newPage(browser, srv.base);
  page.requests = [];
  page.context().on('request', r => page.requests.push(r.url()));
  return page;
}
const nonLocal = (page) => {
  const local = new URL(srv.base).host;
  return page.requests.map(u => new URL(u)).filter(u => !['data:', 'blob:'].includes(u.protocol) && u.host !== local).map(u => u.href);
};

describe('LMS-42 self-hosted demo seed', () => {
  test('LMS-42: browsing the seeded courses and playing every seeded video contacts no non-local host', async () => {
    const page = await loggedPage();
    await loginAs(page, 'admin');
    const courses = (await apiFromPage(page, '/api/courses')).data;
    assert.ok(courses.length >= 2, 'seeded courses present');
    const videos = [];
    await page.goto('/#/catalog');
    await page.locator('#list a.card').first().waitFor();
    for (const c of courses) {
      await page.goto(`/#/course/${c.id}`);
      await page.locator('h1', { hasText: c.title }).waitFor();
      await page.goto(`/#/admin/course/${c.id}`);
      await page.locator('h1', { hasText: c.title }).waitFor();
      const detail = (await apiFromPage(page, `/api/courses/${c.id}`)).data;
      for (const m of detail.modules) for (const l of m.lessons) if (l.type === 'video') videos.push(l);
    }
    assert.equal(videos.length, 4, 'four seeded video lessons');
    for (const l of videos) {
      assert.match(l.video_url, /^\/demo\/[a-z-]+\.mp4$/, `${l.title}: video_url is self-hosted`);
      await page.goto(`/#/lesson/${l.id}`);
      await page.locator('#vid').waitFor();
      // Metadata loaded, or the load failed (e.g. an external host the harness aborted): fail with the host, not a timeout.
      await page.waitForFunction(() => { const v = document.querySelector('#vid'); return v && ((v.readyState >= 1 && v.duration > 0) || v.error); });
      assert.deepEqual(nonLocal(page), [], `${l.title}: requests to non-local hosts:\n${nonLocal(page).join('\n')}`);
      const clip = await page.evaluate(async () => {
        const v = document.querySelector('#vid'); v.muted = true; await v.play();
        const t0 = v.currentTime;
        await new Promise(r => { const f = () => { if (v.currentTime > t0 + 0.5) { v.removeEventListener('timeupdate', f); r(); } }; v.addEventListener('timeupdate', f); });
        v.pause();
        return { duration: v.duration, src: v.currentSrc };
      });
      assert.equal(new URL(clip.src).host, new URL(srv.base).host, `${l.title}: played from the local server`);
      assert.ok(clip.duration >= l.duration_sec, `${l.title}: clip (${clip.duration} s) is at least duration_sec (${l.duration_sec} s), so it can be completed`);
    }
    for (const hash of ['#/', '#/catalog', '#/certificates', '#/admin/courses']) await page.goto('/' + hash);
    await page.waitForLoadState('networkidle');
    assert.ok(page.requests.some(u => u.includes('/demo/')), 'the log did record the media requests');
    assert.deepEqual(nonLocal(page), [], `requests to non-local hosts:\n${nonLocal(page).join('\n')}`);
    assert.deepEqual(page.context().externalRequests, []);
    assertNoPageErrors(page);
    await closePage(page);
  });

  test('LMS-42: a learner plays a seeded lesson with no non-local request', async () => {
    const page = await loggedPage();
    await loginAs(page, 'lina');
    await page.goto('/#/catalog');
    await page.locator('#list a.card', { hasText: 'Effective Communication' }).click();
    await page.locator('h1', { hasText: 'Effective Communication' }).waitFor();
    const enrol = page.getByRole('button', { name: /enrol/i });
    if (await enrol.count()) { await enrol.first().click(); }
    await page.locator('a.item', { hasText: 'Active listening' }).click();
    await page.locator('#vid').waitFor();
    await page.waitForFunction(() => { const v = document.querySelector('#vid'); return v && v.readyState >= 1; });
    const beat = page.waitForResponse(r => /\/api\/lessons\/\d+\/progress$/.test(r.url()) && r.request().method() === 'POST');
    await page.evaluate(async () => {
      const v = document.querySelector('#vid'); v.muted = true; await v.play();
      await new Promise(r => { const f = () => { if (v.currentTime > 1.5) { v.removeEventListener('timeupdate', f); r(); } }; v.addEventListener('timeupdate', f); });
      v.pause();
    });
    assert.equal((await beat).status(), 200);
    await page.waitForLoadState('networkidle');
    assert.deepEqual(nonLocal(page), [], `requests to non-local hosts:\n${nonLocal(page).join('\n')}`);
    assertNoPageErrors(page);
    await closePage(page);
  });
});
