import { describe, it, expect } from 'vitest';
import { loadApp } from '../setup.js';

// Real markup captured live from the actual Feed page (data-route="all_feeds"),
// see test/fixtures/feed-page.html. .fcom_feed_box is the real container we
// insert our banner into, as the first child, ahead of FluentCommunity's own
// welcome box / post composer / post list.

// The sign-in step (ensureAuth) adds a few async hops before the dashboard renders, so flush a
// whole macrotask rather than counting microtask ticks.
async function waitForMicrotasks() {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe('Feed page dashboard banner (mounts into the real portal shell, not a separate page)', () => {
  it('inserts the banner as the first child of .fcom_feed_box', async () => {
    const { mountUI } = loadApp({ fixture: 'feed-page', bodyAttrs: { 'data-route': 'all_feeds' } });
    mountUI();
    await waitForMicrotasks();

    const feedBox = document.querySelector('.fcom_feed_box');
    expect(feedBox.firstElementChild.id).toBe('sv-feed-dashboard');
  });

  it('Home is dashboard-only: the native welcome box, post composer and post list are hidden, not removed (the feed lives on its own pages)', async () => {
    const { mountUI } = loadApp({ fixture: 'feed-page', bodyAttrs: { 'data-route': 'all_feeds' } });
    mountUI();
    await waitForMicrotasks();

    const welcomeBox = document.querySelector('.fcom_welcome_box');
    const composer = document.querySelector('.create_status_holder');
    const timeline = document.querySelector('.all_feeds_holder').closest('.fcom_feed_style_timeline');

    // Still present in the DOM - never removed, so Vue can keep managing them...
    expect(welcomeBox).not.toBeNull();
    expect(composer).not.toBeNull();
    expect(timeline).not.toBeNull();
    // ...just hidden
    expect(welcomeBox.style.display).toBe('none');
    expect(composer.style.display).toBe('none');
    expect(timeline.style.display).toBe('none');
    // no Home | Feed switch and no "From the community" strip (FluentCommunity's right column has Latest missions)
    expect(document.getElementById('sv-home-switch')).toBeNull();
    expect(document.getElementById('sv-feed-dashboard').textContent).not.toContain('From the community');
  });

  it('keeps native content hidden across repeated mountUI() calls, even if something reappears in the DOM', async () => {
    const { mountUI } = loadApp({ fixture: 'feed-page', bodyAttrs: { 'data-route': 'all_feeds' } });
    mountUI();
    await waitForMicrotasks();

    // Simulate Vue reactively un-hiding or re-adding native content.
    const welcomeBox = document.querySelector('.fcom_welcome_box');
    welcomeBox.style.display = '';

    mountUI();
    await waitForMicrotasks();

    expect(welcomeBox.style.display).toBe('none');
  });

  it('shows a "coming soon" card since the real lessons manifest is empty', async () => {
    const { mountUI } = loadApp({ fixture: 'feed-page', bodyAttrs: { 'data-route': 'all_feeds' } });
    mountUI();
    await waitForMicrotasks();

    const banner = document.getElementById('sv-feed-dashboard');
    expect(banner.textContent).toContain('Coming soon');
  });

  it('shows 0 completed and a streak of 0 with no completion history', async () => {
    const { mountUI } = loadApp({ fixture: 'feed-page', bodyAttrs: { 'data-route': 'all_feeds' } });
    mountUI();
    await waitForMicrotasks();

    const statValues = Array.from(document.querySelectorAll('.sv-dash-stat-value')).map((el) => el.textContent);
    expect(statValues).toEqual(['0', '0']);
  });

  it('regression: does not count completions from other courses (FEED_DASHBOARD_LESSONS is empty today, so nothing should count)', async () => {
    // Reproduces the real bug found live: lesson_completions held rows from
    // "YouTube Lessons in Order" testing earlier this session, which leaked
    // into the "Daily Shona Lessons" dashboard's completed count (showed 4
    // instead of 0).
    const { mountUI } = loadApp({
      fixture: 'feed-page',
      bodyAttrs: { 'data-route': 'all_feeds' },
      supabaseOverrides: {
        selectResult: {
          data: [
            { lesson_id: '75', completed_at: new Date().toISOString() },
            { lesson_id: '76', completed_at: new Date().toISOString() },
          ],
          error: null,
        },
      },
    });
    mountUI();
    await waitForMicrotasks();

    const statValues = Array.from(document.querySelectorAll('.sv-dash-stat-value')).map((el) => el.textContent);
    expect(statValues).toEqual(['0', '0']);
  });

  it('regression: a signed-out visitor never sees "Could not load your progress ... uuid null" (the lookup is skipped, not run with a null user id)', async () => {
    const { mountUI } = loadApp({
      fixture: 'feed-page',
      bodyAttrs: { 'data-route': 'all_feeds' },
      supabaseOverrides: {
        selectResultByTable: {
          lesson_completions: { data: null, error: { message: 'invalid input syntax for type uuid: "null"' } },
        },
      },
    });
    mountUI();
    await waitForMicrotasks();

    expect(document.getElementById('sv-feed-dashboard').textContent).not.toContain('Could not load your progress');
  });

  it('regression: "JWT issued at future" right after sign-in is retried, not shown (two Supabase servers\' clocks a second apart)', async () => {
    let calls = 0;
    const app = loadApp({
      fixture: 'feed-page',
      bodyAttrs: { 'data-route': 'all_feeds' },
      supabaseOverrides: {
        auth: { getSession: async () => ({ data: { session: { user: { id: 'u1', email: 'a@b.c' } } } }) },
        selectResultByTable: {
          lesson_completions: () => (++calls === 1
            ? { data: null, error: { message: 'JWT issued at future' } }
            : { data: [], error: null }),
        },
      },
    });
    app._setProgressRetryDelay(0);
    app.mountUI();
    await new Promise((r) => setTimeout(r, 20));

    const text = document.getElementById('sv-feed-dashboard').textContent;
    expect(calls).toBe(2);
    expect(text).not.toContain('Could not load');
    expect(text).not.toContain('JWT');
  });

  it('regression: if progress still will not load, shows a plain message with a Try again button (no technical error text)', async () => {
    let calls = 0;
    const app = loadApp({
      fixture: 'feed-page',
      bodyAttrs: { 'data-route': 'all_feeds' },
      supabaseOverrides: {
        auth: { getSession: async () => ({ data: { session: { user: { id: 'u1', email: 'a@b.c' } } } }) },
        selectResultByTable: {
          lesson_completions: () => (++calls <= 2
            ? { data: null, error: { message: 'JWT issued at future' } }
            : { data: [], error: null }),
        },
      },
    });
    app._setProgressRetryDelay(0);
    app.mountUI();
    await new Promise((r) => setTimeout(r, 20));

    const banner = document.getElementById('sv-feed-dashboard');
    expect(banner.textContent).toContain('Your progress didn\'t load');
    expect(banner.textContent).not.toContain('JWT');
    const retry = banner.querySelector('.sv-dash-retry');
    expect(retry).not.toBeNull();

    retry.click();
    await new Promise((r) => setTimeout(r, 20));
    expect(calls).toBe(3);
    expect(banner.textContent).not.toContain('didn\'t load');
  });

  it('free first: signed out, Home offers "Start lesson 1 free" through a free account sign-up', async () => {
    const { mountUI } = loadApp({ fixture: 'feed-page', bodyAttrs: { 'data-route': 'all_feeds' } });
    document.body.insertAdjacentHTML('beforeend', '<a class="fcom_login_btn" href="https://speakshona.com/pinda"></a>');
    mountUI();
    await waitForMicrotasks();

    const btn = document.querySelector('#sv-feed-dashboard .sv-dash-lesson-btn');
    expect(btn.getAttribute('href')).toContain('/pinda?redirect_to=');
  });

  it('signed out: no tick / flame / map icons, only the start card', async () => {
    const { mountUI } = loadApp({ fixture: 'feed-page', bodyAttrs: { 'data-route': 'all_feeds' } });
    document.body.insertAdjacentHTML('beforeend', '<a class="fcom_login_btn" href="https://speakshona.com/pinda"></a>');
    mountUI();
    await waitForMicrotasks();

    expect(document.querySelector('#sv-feed-dashboard .sv-dash-stats')).toBeNull();
    expect(document.querySelector('#sv-feed-dashboard .sv-dash-lesson-btn')).not.toBeNull();
  });

  it('clicking the start button swaps the card for grey placeholder lines straight away, so no half-loaded page flashes before the redirect', async () => {
    const { mountUI } = loadApp({ fixture: 'feed-page', bodyAttrs: { 'data-route': 'all_feeds' } });
    document.body.insertAdjacentHTML('beforeend', '<a class="fcom_login_btn" href="https://speakshona.com/pinda"></a>');
    mountUI();
    await waitForMicrotasks();

    const btn = document.querySelector('#sv-feed-dashboard .sv-dash-lesson-btn');
    btn.addEventListener('click', (e) => e.preventDefault());
    btn.click();
    await new Promise((r) => setTimeout(r, 5)); // the swap happens right after the click, once the browser has taken the link
    expect(document.querySelector('#sv-feed-dashboard .sv-skel')).not.toBeNull();
    expect(document.querySelector('#sv-feed-dashboard .sv-dash-lesson-btn')).toBeNull();
  });

  it('while loading with nothing saved, shows grey placeholder lines (not text, not a half-built card)', async () => {
    localStorage.clear();
    const { mountUI } = loadApp({ fixture: 'feed-page', bodyAttrs: { 'data-route': 'all_feeds' } });
    mountUI();
    expect(document.querySelector('#sv-feed-dashboard .sv-skel')).not.toBeNull();
    await waitForMicrotasks();
    expect(document.querySelector('#sv-feed-dashboard .sv-skel')).toBeNull();
  });

  it('shows what was on screen last time straight away while the fresh data loads', async () => {
    localStorage.setItem('sv_dash_in', '<div id="from-cache">cached card</div>');
    const { mountUI } = loadApp({ fixture: 'feed-page', bodyAttrs: { 'data-route': 'all_feeds' } });
    mountUI();
    expect(document.getElementById('from-cache')).not.toBeNull();
    await waitForMicrotasks();
    expect(document.getElementById('from-cache')).toBeNull();
    localStorage.clear();
  });

  it('brand-new learners get no month squares (nothing to show yet)', async () => {
    const { mountUI } = loadApp({ fixture: 'feed-page', bodyAttrs: { 'data-route': 'all_feeds' } });
    mountUI();
    await waitForMicrotasks();

    const banner = document.getElementById('sv-feed-dashboard');
    expect(banner.querySelector('.sv-dash-month')).toBeNull();
    expect(banner.querySelector('.sv-dash-cal')).toBeNull();
  });

  it('is idempotent: repeated mountUI() calls (as scheduleMountUI triggers on feed mutations) do not duplicate the banner', async () => {
    const { mountUI } = loadApp({ fixture: 'feed-page', bodyAttrs: { 'data-route': 'all_feeds' } });
    mountUI();
    await waitForMicrotasks();
    mountUI();
    mountUI();
    await waitForMicrotasks();

    expect(document.querySelectorAll('#sv-feed-dashboard').length).toBe(1);
  });

  it('does not mount on the lesson page route', async () => {
    const { mountUI } = loadApp({ fixture: 'lesson-not-completed', bodyAttrs: { 'data-route': 'view_lesson' } });
    mountUI();
    await waitForMicrotasks();

    expect(document.getElementById('sv-feed-dashboard')).toBeNull();
  });

  it('does nothing if .fcom_feed_box is missing (e.g. still loading)', async () => {
    const { mountUI } = loadApp({ bodyAttrs: { 'data-route': 'all_feeds' } });
    expect(() => mountUI()).not.toThrow();
    expect(document.getElementById('sv-feed-dashboard')).toBeNull();
  });
});

describe('getTotalCompletedCount() / getCurrentLesson() (feed dashboard helpers)', () => {
  it('getTotalCompletedCount dedupes by lesson id', () => {
    const { getTotalCompletedCount } = loadApp();
    expect(getTotalCompletedCount(['75', '75', '76'])).toBe(2);
  });

  it('getCurrentLesson returns the first not-yet-completed lesson', () => {
    const { getCurrentLesson } = loadApp();
    const lessons = [
      { id: '75', title: 'Lesson 1', url: 'https://example.com/75' },
      { id: '76', title: 'Lesson 2', url: 'https://example.com/76' },
    ];
    expect(getCurrentLesson(lessons, ['75'])).toEqual(lessons[1]);
  });

  it('FEED_DASHBOARD_LESSONS starts empty (Daily Shona Lessons has no published lessons yet)', () => {
    const { FEED_DASHBOARD_LESSONS } = loadApp();
    expect(FEED_DASHBOARD_LESSONS).toEqual([]);
  });
});

describe('filterCompletionsForCourse()', () => {
  const courseLessons = [
    { id: '75', title: 'Lesson 1', url: 'https://example.com/75' },
    { id: '76', title: 'Lesson 2', url: 'https://example.com/76' },
  ];

  it('keeps only rows whose lesson_id belongs to this course', () => {
    const { filterCompletionsForCourse } = loadApp();
    const rows = [
      { lesson_id: '75', completed_at: '2026-01-01' },
      { lesson_id: '999', completed_at: '2026-01-02' }, // a different course's lesson
      { lesson_id: '76', completed_at: '2026-01-03' },
    ];
    expect(filterCompletionsForCourse(rows, courseLessons)).toEqual([
      { lesson_id: '75', completed_at: '2026-01-01' },
      { lesson_id: '76', completed_at: '2026-01-03' },
    ]);
  });

  it('returns an empty array when the course has no lessons in its manifest', () => {
    const { filterCompletionsForCourse } = loadApp();
    const rows = [{ lesson_id: '75', completed_at: '2026-01-01' }];
    expect(filterCompletionsForCourse(rows, [])).toEqual([]);
  });

  it('matches ids regardless of string/number type mismatch', () => {
    const { filterCompletionsForCourse } = loadApp();
    const rows = [{ lesson_id: 75, completed_at: '2026-01-01' }];
    expect(filterCompletionsForCourse(rows, courseLessons)).toEqual(rows);
  });
});
