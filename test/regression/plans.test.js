import { describe, it, expect } from 'vitest';
import { loadApp } from '../setup.js';

// The lock screen visitors see on the Daily Shona Lessons course (real markup captured from the live
// portal, see test/fixtures/paywall-page.html). The native cards become one Daily Lessons plan with a
// Monthly / Yearly switch, built from their real prices and checkout links. The fixture still has the two
// "+ Weekly Live Lessons" cards: those products were deleted, so they must never show.

const mount = () => {
  const app = loadApp({ fixture: 'paywall-page', bodyAttrs: { 'data-route': 'view_course' } });
  app.mountUI();
  return app;
};
const card = (id) => document.querySelector('#sv-plans .sv-plan[data-plan="' + id + '"]');

describe('Daily Lessons sales page', () => {
  const planNames = () => Array.from(document.querySelectorAll('#sv-plans .sv-plan-name')).map((n) => n.textContent);

  it('shows one plan, Daily Lessons — never a Live plan, even if a live product card is on the page', () => {
    mount();
    expect(planNames()).toEqual(['Daily Lessons']);
    expect(document.getElementById('sv-plans').textContent).not.toMatch(/live classes for|Weekly Live Lessons|\+ Live/i);
  });

  it('works the same with only the monthly and yearly products on the page (the live site today)', () => {
    const app = loadApp({ fixture: 'paywall-page', bodyAttrs: { 'data-route': 'view_course' } });
    document.querySelectorAll('.fcom_paywall').forEach((c) => { if (/live/i.test(c.textContent)) c.remove(); });
    expect(document.querySelectorAll('.fcom_paywall').length).toBe(2);
    app.mountUI();
    expect(planNames()).toEqual(['Daily Lessons']);
    expect(card('base').querySelector('.sv-plan-price').textContent).toContain('$199');
    document.querySelector('#sv-plans [data-period="month"]').click();
    expect(card('base').querySelector('.sv-plan-price').textContent).toContain('$22');
  });

  it('lists what Daily Lessons includes', () => {
    mount();
    expect(Array.from(card('base').querySelectorAll('.sv-plan-list li')).map((li) => li.textContent)).toEqual([
      'Self-paced daily Zuva lessons',
      'Every lesson word in the mazwi flashcard app',
      'Missions and the community',
      'Recordings of the adult live classes',
    ]);
  });

  it('opens on Yearly with the real price and the real annual checkout link', () => {
    mount();
    expect(card('base').querySelector('.sv-plan-price').textContent).toContain('$199');
    expect(card('base').querySelector('.sv-plan-btn').getAttribute('href')).toContain('item_id=13');
    expect(card('base').querySelector('.sv-plan-sub').textContent).toContain('16.58');
  });

  it('switching to Monthly shows $22 and the monthly checkout link', () => {
    mount();
    document.querySelector('#sv-plans [data-period="month"]').click();
    expect(card('base').querySelector('.sv-plan-price').textContent).toContain('$22');
    expect(card('base').querySelector('.sv-plan-btn').getAttribute('href')).toContain('item_id=12');
    expect(document.querySelector('#sv-plans [data-period="month"]').getAttribute('aria-pressed')).toBe('true');
  });

  it('the button says exactly which plan you are joining', () => {
    mount();
    expect(card('base').querySelector('.sv-plan-btn').textContent).toBe('Join Daily Lessons');
    expect(document.querySelector('#sv-plans .sv-plans-bill').textContent).toBe('Choose how you pay');
  });

  it('shows the biggest saving on the Yearly switch, worked out from the prices (25% for Daily Lessons)', () => {
    mount();
    expect(document.querySelector('#sv-plans .sv-plans-save').textContent).toBe('Save 25%');
  });

  it('keeps the native lock box and cards in the page, hidden (Vue keeps managing them)', () => {
    mount();
    const lockBox = document.querySelector('.space_lock_box');
    const cards = document.querySelector('.fcom_paywall_cards');
    expect(lockBox).not.toBeNull();
    expect(cards).not.toBeNull();
    expect(lockBox.style.display).toBe('none');
    expect(cards.style.display).toBe('none');
    expect(cards.querySelectorAll('.fcom_paywall').length).toBe(4);
  });

  it('offers a log-in link for people who already have an account', () => {
    mount();
    const a = document.querySelector('#sv-plans .sv-plans-login a');
    expect(a.getAttribute('href')).toContain('/pinda');
  });

  it('free first: a signed-out visitor sees a quiet start button (a free account) and the plans tucked behind "Membership plans", with no lesson count in the copy', () => {
    mount();
    const free = document.querySelector('#sv-plans .sv-free .sv-free-btn');
    expect(free.getAttribute('href')).toContain('/pinda');
    expect(document.getElementById('sv-plans').firstElementChild.className).toBe('sv-free');
    expect(document.querySelector('#sv-plans .sv-plans-more').hidden).toBe(true);
    document.querySelector('#sv-plans .sv-plans-toggle').click();
    expect(document.querySelector('#sv-plans .sv-plans-more').hidden).toBe(false);
    expect(document.getElementById('sv-plans').textContent).not.toMatch(/d+ lessons/);
  });

  it('is idempotent and puts the plans back on top if Vue re-rendered the lock screen', () => {
    const { mountUI } = mount();
    mountUI();
    expect(document.querySelectorAll('#sv-plans').length).toBe(1);
    document.getElementById('sv-plans').remove();
    mountUI();
    expect(document.querySelectorAll('#sv-plans').length).toBe(1);
    expect(document.querySelector('.space_default_lockscreen').firstElementChild.id).toBe('sv-plans');
  });

  it('leaves other courses alone, and does nothing when there are no plans (already a member)', () => {
    let app = loadApp({ fixture: 'paywall-page', bodyAttrs: { 'data-route': 'view_course' } });
    document.querySelector('.fcom_single_layout').setAttribute('course_slug', 'replays');
    app.mountUI();
    expect(document.getElementById('sv-plans')).toBeNull();

    app = loadApp({ fixture: 'paywall-page', bodyAttrs: { 'data-route': 'view_course' } });
    document.querySelector('.fcom_paywall_cards').innerHTML = '';
    app.mountUI();
    expect(document.getElementById('sv-plans')).toBeNull();
  });
});

describe('Locked lesson (a lesson the person does not have yet)', () => {
  const locked = '<p class="fcom_lesson_number">Lesson 4 of 5</p><div class="fcom_locked_container"><div class="fcom_locker"><h1>This lesson is currently locked</h1><p>Please enroll in this course to access this lesson</p><a href="https://speakshona.com/shonaverse/course/shona-lessons/lessons" class="el-button">Back to Course</a></div></div>';

  it('replaces the native "currently locked" box with one calm line and a plans button (native content hidden, not removed)', () => {
    const { mountUI } = loadApp({ bodyAttrs: { 'data-route': 'view_lesson' } });
    document.body.insertAdjacentHTML('beforeend', locked);
    mountUI();
    mountUI();
    expect(document.querySelectorAll('#sv-locker').length).toBe(1);
    expect(document.querySelector('#sv-locker .sv-locker-title').textContent).toBe('Ready for the next lesson?');
    expect(document.querySelector('#sv-locker .sv-locker-btn').getAttribute('href')).toContain('/lessons?plans=1');
    expect(document.querySelector('.fcom_locker h1').style.display).toBe('none');
    expect(document.getElementById('sv-locker').textContent).not.toMatch(/d+ lessons|free/i);
  });
});
