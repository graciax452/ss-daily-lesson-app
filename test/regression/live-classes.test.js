import { describe, it, expect, afterEach, vi, onTestFinished } from 'vitest';
import { loadApp } from '../setup.js';

// Live Classes space: a static page with the adults' class card (countdown, then a Join button) and a
// recordings button. The class is fixed at UTC-7 (Vancouver) and shown in the viewer's time zone.

function visit(path) { window.history.pushState({}, '', path); }
afterEach(() => { visit('/'); });
const tick = () => new Promise((r) => setTimeout(r, 0));
async function settle() { for (let i = 0; i < 6; i++) await tick(); }

describe('Live class schedule maths (Vancouver time, daylight saving aware)', () => {
  it('kids 11:45am and adults 12:45pm Pacific on Fri 9 Oct 2026 are 18:45 and 19:45 UTC (PDT = UTC-7)', () => {
    const { zonedInstant } = loadApp();
    expect(zonedInstant('2026-10-09', '11:45', 'America/Vancouver')).toBe(Date.UTC(2026, 9, 9, 18, 45));
    expect(zonedInstant('2026-10-09', '12:45', 'America/Vancouver')).toBe(Date.UTC(2026, 9, 9, 19, 45));
  });

  // New York, not Vancouver: BC stays on daylight time all year from 2026, so its clocks no longer go back
  it('where the clocks go back (New York, Nov 1) the same wall-clock time is an hour later in UTC', () => {
    const { zonedInstant } = loadApp();
    expect(zonedInstant('2026-10-09', '11:45', 'America/New_York')).toBe(Date.UTC(2026, 9, 9, 15, 45));
    expect(zonedInstant('2026-11-06', '11:45', 'America/New_York')).toBe(Date.UTC(2026, 10, 6, 16, 45));
  });

  const adults = (app) => app.LIVE_CLASSES_DEFAULT.find((c) => c.id === 'adults');
  const FIRST = Date.UTC(2027, 0, 22, 19, 45); // 12:45pm at UTC-7
  const LAST = Date.UTC(2027, 2, 19, 19, 45);

  it('the only class is the adults class, fixed at UTC-7 whatever the device thinks Vancouver does', () => {
    const app = loadApp();
    expect(app.LIVE_CLASSES_DEFAULT.map((c) => c.id)).toEqual(['adults']);
    expect(adults(app).tz).toBe('Etc/GMT+7');
    expect(adults(app).meet_url).toBe(''); // public file: never a Meet link
  });

  it('before 22 Jan 2027 the next class is 22 Jan, 19:45 to 20:30 UTC', () => {
    const app = loadApp();
    [Date.UTC(2026, 11, 25), Date.UTC(2027, 0, 15, 20, 0), FIRST - 60000].forEach((now) => {
      expect(app.nextLiveSession(adults(app), now)).toEqual({ start: FIRST, end: Date.UTC(2027, 0, 22, 20, 30) });
    });
  });

  it('stays on the current class until it ends, then moves to the following Friday', () => {
    const app = loadApp();
    expect(app.nextLiveSession(adults(app), FIRST + 44 * 60000).start).toBe(FIRST);
    expect(app.nextLiveSession(adults(app), FIRST + 46 * 60000).start).toBe(Date.UTC(2027, 0, 29, 19, 45));
  });

  it('19 March 2027 is at the same UTC time as 22 Jan, and is the last class', () => {
    const app = loadApp();
    expect(app.nextLiveSession(adults(app), Date.UTC(2027, 2, 13)).start).toBe(LAST);
    expect((LAST - FIRST) % 86400000).toBe(0);
    expect(app.nextLiveSession(adults(app), LAST + 44 * 60000).start).toBe(LAST);
    expect(app.nextLiveSession(adults(app), LAST + 46 * 60000)).toBeNull();
    const html = app.renderLiveCard(adults(app), LAST + 46 * 60000, 'America/Vancouver');
    expect(html).toContain('No upcoming class');
    expect(html).not.toContain('Join class');
  });

  it('a class with no last date carries on', () => {
    const app = loadApp();
    const open = Object.assign({}, adults(app), { last: undefined });
    expect(app.nextLiveSession(open, LAST + 46 * 60000).start).toBe(LAST + 7 * 86400000);
  });

  it('formats the countdown as days, hours and minutes', () => {
    const { formatCountdown } = loadApp();
    expect(formatCountdown((3 * 1440 + 4 * 60 + 12) * 60000)).toBe('3d 4h 12m');
    expect(formatCountdown((5 * 60 + 3) * 60000)).toBe('5h 3m');
    expect(formatCountdown(7 * 60000)).toBe('7m');
  });
});

describe('Times shown in a chosen time zone (never trusts a browser that cannot tell its own zone)', () => {
  const octStart = { start: Date.UTC(2026, 9, 9, 18, 45), end: Date.UTC(2026, 9, 9, 19, 30) };

  const at = (ms) => ({ start: ms, end: ms + 45 * 60000 });

  it('22 Jan 2027: 12:45pm Vancouver, 11:45am Los Angeles, 2:45pm Toronto, 7:45pm London', () => {
    const { liveLocalLabel } = loadApp();
    const s = at(Date.UTC(2027, 0, 22, 19, 45));
    expect(liveLocalLabel(s, 'America/Vancouver')).toContain('Friday · 12:45 PM – 1:30 PM');
    expect(liveLocalLabel(s, 'America/Los_Angeles')).toContain('Friday · 11:45 AM – 12:30 PM');
    expect(liveLocalLabel(s, 'America/New_York')).toContain('Friday · 2:45 PM – 3:30 PM');
    expect(liveLocalLabel(s, 'Europe/London')).toContain('Friday · 7:45 PM – 8:30 PM');
  });

  it('19 Mar 2027 (US clocks have changed, UK not yet): 12:45pm Vancouver and Los Angeles, 3:45pm Toronto, 7:45pm London', () => {
    const { liveLocalLabel } = loadApp();
    const s = at(Date.UTC(2027, 2, 19, 19, 45));
    expect(liveLocalLabel(s, 'America/Vancouver')).toContain('12:45 PM – 1:30 PM');
    expect(liveLocalLabel(s, 'America/Los_Angeles')).toContain('12:45 PM – 1:30 PM');
    expect(liveLocalLabel(s, 'America/New_York')).toContain('3:45 PM – 4:30 PM');
    expect(liveLocalLabel(s, 'Europe/London')).toContain('7:45 PM – 8:30 PM');
  });

  it('an older device that still puts Vancouver on UTC-8 in winter shows 12:45 PM all the same', () => {
    const { liveLocalLabel } = loadApp();
    const orig = Date.prototype.toLocaleTimeString;
    Date.prototype.toLocaleTimeString = function (loc, o) {
      return orig.call(this, loc, o && o.timeZone === 'America/Vancouver' ? Object.assign({}, o, { timeZone: 'Etc/GMT+8' }) : o);
    };
    try {
      expect(liveLocalLabel(at(Date.UTC(2027, 0, 22, 19, 45)), 'America/Vancouver')).toBe('Every Friday · 12:45 PM – 1:30 PM PDT');
    } finally { Date.prototype.toLocaleTimeString = orig; }
  });

  it('the picker lists Vancouver and Los Angeles separately', () => {
    const { LIVE_ZONES } = loadApp();
    expect(LIVE_ZONES.slice(0, 2)).toEqual([['America/Vancouver', 'Vancouver'], ['America/Los_Angeles', 'US Pacific — Los Angeles']]);
  });

  it('Vancouver: an 18:45 UTC class reads 11:45 AM – 12:30 PM PDT', () => {
    const { liveLocalLabel } = loadApp();
    expect(liveLocalLabel(octStart, 'America/Vancouver')).toMatch(/^Every Friday · 11:45 AM – 12:30 PM PDT$/);
  });

  it('Zimbabwe: 8:45 PM – 9:30 PM; Australia: it is Saturday morning there', () => {
    const { liveLocalLabel } = loadApp();
    expect(liveLocalLabel(octStart, 'Africa/Harare')).toMatch(/^Every Friday · 8:45 PM – 9:30 PM/);
    expect(liveLocalLabel(octStart, 'Australia/Sydney')).toMatch(/^Every Saturday · 5:45 AM – 6:30 AM/);
  });

  it('a browser that cannot name its zone (undefined) falls back to Vancouver, so times never come out an hour off', () => {
    const { liveZone, detectedZone } = loadApp();
    const orig = Intl.DateTimeFormat.prototype.resolvedOptions;
    Intl.DateTimeFormat.prototype.resolvedOptions = function () { return Object.assign({}, orig.call(this), { timeZone: undefined }); };
    try {
      localStorage.removeItem('sv_live_tz');
      expect(detectedZone()).toBe('');
      expect(liveZone()).toBe('America/Vancouver');
    } finally { Intl.DateTimeFormat.prototype.resolvedOptions = orig; }
  });

  it('remembers the zone a learner picks, and ignores a nonsense saved value', () => {
    const { liveZone } = loadApp();
    localStorage.setItem('sv_live_tz', 'Europe/London');
    expect(liveZone()).toBe('Europe/London');
    localStorage.setItem('sv_live_tz', 'Not/AZone');
    expect(['Not/AZone']).not.toContain(liveZone());
    localStorage.removeItem('sv_live_tz');
  });

  it('the page has a "Times shown in" picker; choosing a zone re-renders the cards and is saved', async () => {
    // pin the date to before the last class, or the card has no time to show
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.UTC(2026, 9, 6));
    onTestFinished(() => { vi.useRealTimers(); });
    visit('/shonaverse/space/liveclass/home');
    localStorage.removeItem('sv_live_tz');
    const { mountUI } = loadApp({ fixture: 'space-page', bodyAttrs: { 'data-route': 'space_feeds' } });
    mountUI();
    await settle();
    const select = document.getElementById('sv-live-tz-select');
    expect(select).not.toBeNull();
    select.value = 'Africa/Harare';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    expect(localStorage.getItem('sv_live_tz')).toBe('Africa/Harare');
    expect(document.querySelector('#sv-live .sv-live-when').textContent).toMatch(/9:45 PM/);
    localStorage.removeItem('sv_live_tz');
  });
});

describe('Live class cards', () => {
  const withMeet = (LIVE_CLASSES_DEFAULT, meet) => Object.assign({}, LIVE_CLASSES_DEFAULT[0], { meet_url: meet });

  it('shows a greyed countdown before the class and no Join link', () => {
    const { renderLiveCard, LIVE_CLASSES_DEFAULT } = loadApp();
    const html = renderLiveCard(withMeet(LIVE_CLASSES_DEFAULT, 'https://meet.google.com/abc-defg-hij'), Date.UTC(2027, 0, 19, 19, 45));
    expect(html).toContain('Starts in 3d');
    expect(html).not.toContain('meet.google.com');
  });

  it('turns into a Join button 10 minutes before the start and until it ends', () => {
    const { renderLiveCard, LIVE_CLASSES_DEFAULT } = loadApp();
    const cls = withMeet(LIVE_CLASSES_DEFAULT, 'https://meet.google.com/abc-defg-hij');
    const start = Date.UTC(2027, 0, 22, 19, 45);
    expect(renderLiveCard(cls, start - 11 * 60000)).not.toContain('Join class');
    expect(renderLiveCard(cls, start - 9 * 60000)).toContain('href="https://meet.google.com/abc-defg-hij"');
    expect(renderLiveCard(cls, start + 20 * 60000)).toContain('Join class');
  });

  it('says "Join link coming" rather than a dead button when there is no Meet link yet', () => {
    const { renderLiveCard, LIVE_CLASSES_DEFAULT } = loadApp();
    const html = renderLiveCard(LIVE_CLASSES_DEFAULT[0], Date.UTC(2027, 0, 22, 19, 45));
    expect(html).toContain('Join link coming');
    expect(html).not.toContain('<a ');
  });

  it('refuses a non-http link (a bad value in the table cannot become a javascript: link)', () => {
    const { renderLiveCard, LIVE_CLASSES_DEFAULT } = loadApp();
    const html = renderLiveCard(withMeet(LIVE_CLASSES_DEFAULT, 'javascript:alert(1)'), Date.UTC(2027, 0, 22, 19, 45));
    expect(html).not.toContain('javascript:');
  });

  it('one recordings button, for the Adult Replays course; "coming soon" if there is no link', () => {
    const { renderLiveRecordings, LIVE_CLASSES_DEFAULT } = loadApp();
    const html = renderLiveRecordings(LIVE_CLASSES_DEFAULT);
    expect(html).toContain('href="https://speakshona.com/shonaverse/course/replays-jumpstart/lessons"');
    expect(html).toContain('Adults recordings');
    expect(html).not.toContain('Kids');
    expect(renderLiveRecordings([Object.assign({}, LIVE_CLASSES_DEFAULT[0], { recordings_url: '' })])).toContain('Adults recordings · coming soon');
  });
});

describe('Live Classes space page', () => {
  it('replaces the posts area with the adults card only, and hides (not removes) the native content', async () => {
    visit('/shonaverse/space/liveclass/home');
    const { mountUI } = loadApp({ fixture: 'space-page', bodyAttrs: { 'data-route': 'space_feeds' } });
    mountUI();
    await settle();
    const page = document.getElementById('sv-live');
    expect(page).not.toBeNull();
    expect(page.querySelectorAll('.sv-live-card').length).toBe(1);
    expect(page.textContent).not.toMatch(/kids/i);
    expect(page.textContent).not.toContain('Pick your class');
    expect(page.textContent).toContain('Adults class');
    const body = document.querySelector('.fhr_content_layout_body');
    expect(body).not.toBeNull();
    expect(body.style.display).toBe('none');
    expect(page.nextElementSibling).toBe(body);
  });

  it('has a welcome line, an icon on the class card and a "before you join" strip', async () => {
    visit('/shonaverse/space/liveclass/home');
    const { mountUI } = loadApp({ fixture: 'space-page', bodyAttrs: { 'data-route': 'space_feeds' } });
    mountUI();
    await settle();
    const page = document.getElementById('sv-live');
    expect(page.querySelector('.sv-live-intro')).not.toBeNull();
    expect(page.querySelectorAll('.sv-live-icon').length).toBe(1);
    expect(page.querySelector('.sv-live-tips').textContent).toContain('Before you join');
  });

  const openWith = async (now, data) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(now);
    onTestFinished(() => { vi.useRealTimers(); });
    visit('/shonaverse/space/liveclass/home');
    const { mountUI } = loadApp({
      fixture: 'space-page',
      bodyAttrs: { 'data-route': 'space_feeds' },
      supabaseOverrides: { selectResultByTable: { live_classes: { data, error: null } } },
    });
    mountUI();
    await settle();
    return document.getElementById('sv-live');
  };

  it('uses the Meet and recordings links from the live_classes table, and ignores a leftover kids row', async () => {
    const page = await openWith(Date.UTC(2027, 0, 22, 19, 40), [
      { id: 'kids', meet_url: 'https://meet.google.com/kkk-kkkk-kkk', recordings_url: 'https://speakshona.com/rec/kids' },
      { id: 'adults', meet_url: 'https://meet.google.com/zzz-zzzz-zzz', recordings_url: 'https://speakshona.com/rec/adults' },
    ]);
    expect(page.querySelector('a[href="https://meet.google.com/zzz-zzzz-zzz"]')).not.toBeNull();
    expect(page.querySelector('a[href="https://speakshona.com/rec/adults"]')).not.toBeNull();
    expect(page.querySelectorAll('.sv-live-card').length).toBe(1);
    expect(page.innerHTML).not.toMatch(/kids|kkk/i);
  });

  it('an empty recordings link in the table keeps the Adult Replays link', async () => {
    const page = await openWith(Date.UTC(2027, 0, 19), [{ id: 'adults', meet_url: '', recordings_url: '' }]);
    expect(page.querySelector('.sv-live-rec-btn').getAttribute('href')).toBe('https://speakshona.com/shonaverse/course/replays-jumpstart/lessons');
  });

  it('a last_date in the table overrides the one in the code', async () => {
    const page = await openWith(Date.UTC(2027, 1, 1), [{ id: 'adults', last_date: '2027-01-29' }]);
    expect(page.textContent).toContain('No upcoming class');
  });

  it('is idempotent', async () => {
    visit('/shonaverse/space/liveclass/home');
    const { mountUI } = loadApp({ fixture: 'space-page', bodyAttrs: { 'data-route': 'space_feeds' } });
    mountUI(); mountUI();
    await settle();
    expect(document.querySelectorAll('#sv-live').length).toBe(1);
  });

  it('does not touch other spaces', async () => {
    visit('/shonaverse/space/general/home');
    const { mountUI } = loadApp({ fixture: 'space-page', bodyAttrs: { 'data-route': 'space_feeds' } });
    mountUI();
    await settle();
    expect(document.getElementById('sv-live')).toBeNull();
    expect(document.querySelector('.fhr_content_layout_body').style.display).not.toBe('none');
  });
});
