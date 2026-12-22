import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const SITE = 'https://agent-jobs.pages.dev';
const SAVED_KEY = 'agentjobs_saved_v1';
const STATUS_KEY = 'agentjobs_saved_status_v1';
const DAY_MS = 86400000;

const data = JSON.parse(readFileSync('out/data/jobs.json', 'utf-8'));
const domData = { ...data, jobs: data.jobs.slice(0, 10) };
const savedHtml = readFileSync('out/saved.html', 'utf-8');
const savedJs = readFileSync('public/saved.js', 'utf-8');

async function loadSavedDom({ savedIds = [], statusMap = null, jobs = domData } = {}) {
  const dom = new JSDOM(savedHtml, { url: SITE + '/saved', runScripts: 'outside-only' });
  if (savedIds.length) {
    dom.window.localStorage.setItem(SAVED_KEY, JSON.stringify(savedIds));
  }
  if (statusMap !== null) {
    dom.window.localStorage.setItem(STATUS_KEY, JSON.stringify(statusMap));
  }
  dom.window.fetch = async () => ({ ok: true, status: 200, json: async () => jobs });
  dom.window.eval(savedJs);
  await new Promise((r) => setTimeout(r, 20));
  return dom;
}

function readStageCounts(doc) {
  const counts = {};
  for (const stage of ['saved', 'applied', 'interview', 'offer', 'closed']) {
    counts[stage] = Number(doc.querySelector(`[data-stage-count="${stage}"]`).textContent);
  }
  return counts;
}

describe('/saved application tracker', () => {
  it('cycles status through saved -> applied -> interview -> offer -> closed -> saved and persists across reload', async () => {
    const job = domData.jobs[0];
    const dom = await loadSavedDom({ savedIds: [job.id] });
    const doc = dom.window.document;

    const btn = doc.querySelector(`[data-status-btn="${job.id}"]`);
    expect(btn).toBeTruthy();
    expect(btn.getAttribute('data-status')).toBe('saved');
    expect(btn.textContent.trim()).toBe('Saved');
    expect(btn.getAttribute('aria-label')).toBe('Status: Saved. Click to mark as Applied');

    const transitions = [
      ['applied', 'Applied', 'Status: Applied. Click to mark as Interview'],
      ['interview', 'Interview', 'Status: Interview. Click to mark as Offer'],
      ['offer', 'Offer', 'Status: Offer. Click to mark as Closed'],
      ['closed', 'Closed', 'Status: Closed. Click to mark as Saved'],
      ['saved', 'Saved', 'Status: Saved. Click to mark as Applied'],
    ];

    for (const [status, label, aria] of transitions) {
      btn.click();
      expect(btn.getAttribute('data-status')).toBe(status);
      expect(btn.textContent.trim()).toBe(label);
      expect(btn.getAttribute('aria-label')).toBe(aria);
      expect(doc.querySelector(`[data-job-id="${job.id}"]`).getAttribute('data-status')).toBe(status);

      const savedMap = JSON.parse(dom.window.localStorage.getItem(STATUS_KEY));
      expect(savedMap[job.id].status).toBe(status);
      expect(Number.isNaN(Date.parse(savedMap[job.id].updatedAt))).toBe(false);
    }

    // Advance twice so reload verifies a non-default persisted status + timestamp.
    btn.click();
    btn.click();
    const persisted = JSON.parse(dom.window.localStorage.getItem(STATUS_KEY));
    expect(persisted[job.id].status).toBe('interview');

    const reloaded = await loadSavedDom({ savedIds: [job.id], statusMap: persisted });
    const reloadedBtn = reloaded.window.document.querySelector(`[data-status-btn="${job.id}"]`);
    expect(reloadedBtn.getAttribute('data-status')).toBe('interview');
    expect(reloadedBtn.textContent.trim()).toBe('Interview');
    expect(reloadedBtn.getAttribute('aria-label')).toBe('Status: Interview. Click to mark as Offer');
    expect(readStageCounts(reloaded.window.document)).toEqual({
      saved: 0,
      applied: 0,
      interview: 1,
      offer: 0,
      closed: 0,
    });
    expect(reloaded.window.document.getElementById('saved-activity').textContent).toBe('0 days since last activity');
  });

  it('shows per-stage counts and UTC days since last activity while ignoring unsaved stale entries', async () => {
    const [j0, j1, j2, j3] = domData.jobs;

    // Saved role with no status entry yet -> neutral activity label.
    const emptyActivityDom = await loadSavedDom({ savedIds: [j0.id] });
    expect(emptyActivityDom.window.document.getElementById('saved-tracker').hidden).toBe(false);
    expect(readStageCounts(emptyActivityDom.window.document)).toEqual({
      saved: 1,
      applied: 0,
      interview: 0,
      offer: 0,
      closed: 0,
    });
    expect(emptyActivityDom.window.document.getElementById('saved-activity').textContent).toBe('No status activity yet');

    // Multi-day-ago timestamps across saved roles, plus a fresher stale unsaved role that must be ignored.
    const now = Date.now();
    const multiDayDom = await loadSavedDom({
      savedIds: [j0.id, j1.id, j2.id],
      statusMap: {
        [j0.id]: { status: 'applied', updatedAt: new Date(now - 5 * DAY_MS - 60000).toISOString() },
        [j1.id]: { status: 'interview', updatedAt: new Date(now - 3 * DAY_MS - 60000).toISOString() },
        [j2.id]: { status: 'closed', updatedAt: new Date(now - 9 * DAY_MS - 60000).toISOString() },
        [j3.id]: { status: 'offer', updatedAt: new Date(now - 1000).toISOString() },
      },
    });
    expect(readStageCounts(multiDayDom.window.document)).toEqual({
      saved: 0,
      applied: 1,
      interview: 1,
      offer: 0,
      closed: 1,
    });
    expect(multiDayDom.window.document.getElementById('saved-activity').textContent).toBe('3 days since last activity');

    // 1-day singular phrasing and 0-day recent phrasing.
    const oneDayDom = await loadSavedDom({
      savedIds: [j0.id],
      statusMap: {
        [j0.id]: { status: 'offer', updatedAt: new Date(now - DAY_MS - 60000).toISOString() },
      },
    });
    expect(oneDayDom.window.document.getElementById('saved-activity').textContent).toBe('1 day since last activity');

    const recentDom = await loadSavedDom({
      savedIds: [j0.id],
      statusMap: {
        [j0.id]: { status: 'applied', updatedAt: new Date(now - 2 * 60 * 60 * 1000).toISOString() },
      },
    });
    expect(recentDom.window.document.getElementById('saved-activity').textContent).toBe('0 days since last activity');
  });

  it('upgrades cards in place without removing or reordering them and leaves save/unsave intact', async () => {
    const [j0, j1, j2] = domData.jobs;
    const dom = await loadSavedDom({ savedIds: [j0.id, j1.id, j2.id] });
    const doc = dom.window.document;

    const initialItems = [...doc.querySelectorAll('#saved-list .saved-item')];
    expect(initialItems.map((el) => el.getAttribute('data-job-id'))).toEqual([j0.id, j1.id, j2.id]);

    const middleBtn = initialItems[1].querySelector('[data-status-btn]');
    middleBtn.focus();
    middleBtn.click();
    middleBtn.click();

    const afterItems = [...doc.querySelectorAll('#saved-list .saved-item')];
    expect(afterItems.length).toBe(3);
    expect(afterItems.map((el) => el.getAttribute('data-job-id'))).toEqual([j0.id, j1.id, j2.id]);
    expect(afterItems[0]).toBe(initialItems[0]);
    expect(afterItems[1]).toBe(initialItems[1]);
    expect(afterItems[2]).toBe(initialItems[2]);
    expect(doc.activeElement).toBe(middleBtn);
    expect(JSON.parse(dom.window.localStorage.getItem(SAVED_KEY))).toEqual([j0.id, j1.id, j2.id]);

    // Removing the updated role leaves stale status entries harmlessly and drops them from summary counts.
    initialItems[1].querySelector('[data-remove-saved]').click();
    expect(JSON.parse(dom.window.localStorage.getItem(SAVED_KEY))).toEqual([j0.id, j2.id]);
    expect(readStageCounts(doc)).toEqual({
      saved: 2,
      applied: 0,
      interview: 0,
      offer: 0,
      closed: 0,
    });
    expect(doc.getElementById('saved-activity').textContent).toBe('No status activity yet');

    // Clear all saved empties the list, hides the tracker strip, and shows the empty state.
    doc.getElementById('saved-clear').click();
    expect(JSON.parse(dom.window.localStorage.getItem(SAVED_KEY))).toEqual([]);
    expect(doc.getElementById('saved-tracker').hidden).toBe(true);
    expect(doc.getElementById('saved-empty').hidden).toBe(false);
  });
});
