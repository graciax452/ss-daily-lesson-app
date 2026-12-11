import { describe, it, expect, afterEach } from 'vitest';
import { loadApp } from '../setup.js';

// Regression (2026-12-10): replay courses (camps, Jumpstart) showed Zuva 2's words and other
// learners' submissions, because "Level 1 Day 2: ..." matched Zuva 2 by the number in its title.
// The words panel, mission card, header and submissions column belong to Daily Shona Lessons only.

const MANIFEST = [
  { zuva: 2, week: 1, type: 'lesson', title: 'Hesi, mhoro, mhoroi', slug: 'zuva-02', recycled: ['ehe'], tip: 'A pattern',
    mission: 'Write it in your notebook.', new: [{ shona: 'hesi', english: 'hi (peer register)' }] },
];

const CAMP = '/shonaverse/course/replays-camps/lessons/level-1-day-2-eli-anofarira-kutamba/view';
const ZUVA = '/shonaverse/course/shona-lessons/lessons/day-2/view';

function lessonPage(path, title) {
  history.pushState({}, '', path);
  const app = loadApp({ fixture: 'full-lesson-page' });
  app._setLessonsManifest(MANIFEST);
  document.querySelector('.fcom_lesson_title h1').textContent = title;
  const native = document.createElement('div');
  native.className = 'fc-native-comments';
  document.querySelector('.fcom_lesson_comments').appendChild(native);
  return app;
}

const added = () => ['sv-lesson-header', 'sv-phrasebank', 'sv-lesson-mission', 'sv-submissions-feed-wrap', 'shonaverse-lesson-actions']
  .filter((id) => document.getElementById(id));

afterEach(() => { history.pushState({}, '', '/'); });

describe('lesson add-ons only on Daily Shona Lessons', () => {
  it('knows which course a lesson page is in', () => {
    const { isOtherCoursePage } = loadApp();
    history.pushState({}, '', CAMP);
    expect(isOtherCoursePage()).toBe(true);
    history.pushState({}, '', '/shonaverse/course/replays-jumpstart/lessons/anything/view');
    expect(isOtherCoursePage()).toBe(true);
    history.pushState({}, '', ZUVA);
    expect(isOtherCoursePage()).toBe(false);
    history.pushState({}, '', '/');
    expect(isOtherCoursePage()).toBe(false); // no course in the address: unchanged behaviour
  });

  it('a camp replay "Level 1 Day 2" lesson shows only its own video and text', () => {
    const { mountUI } = lessonPage(CAMP, 'Level 1 Day 2: Eli anofarira kutamba');
    mountUI();
    expect(added()).toEqual([]);
    expect(document.querySelector('.fcom_lesson_title').classList.contains('sv-has-header')).toBe(false);
    expect(document.querySelector('.fc-native-comments').style.display).toBe('');
  });

  it('a Zuva lesson still gets its words, mission, header and submissions', () => {
    const { mountUI } = lessonPage(ZUVA, 'Day 2');
    mountUI();
    expect(added()).toEqual(['sv-lesson-header', 'sv-phrasebank', 'sv-lesson-mission', 'sv-submissions-feed-wrap', 'shonaverse-lesson-actions']);
    expect(document.getElementById('sv-phrasebank').textContent).toContain('hesi');
  });

  it('moving from a Zuva lesson to a replay lesson without a reload takes the add-ons away again', () => {
    const { mountUI } = lessonPage(ZUVA, 'Day 2');
    mountUI();
    expect(document.querySelector('.fc-native-comments').style.display).toBe('none');

    history.pushState({}, '', CAMP);
    document.querySelector('.fcom_lesson_title h1').textContent = 'Level 1 Day 2: Eli anofarira kutamba';
    mountUI();
    expect(added()).toEqual([]);
    expect(document.querySelector('.fcom_lesson_title').classList.contains('sv-has-header')).toBe(false);
    expect(document.querySelector('.fc-native-comments').style.display).toBe('');
  });
});
