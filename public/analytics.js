/* AgentJobs PostHog wiring (P3).
 * Loaded only when config/analytics.json is enabled with a real project token
 * (components/Analytics.js renders the config meta and this script together).
 * Autocapture and pageviews are OFF; only THREE named events are captured:
 *   job_card_click, apply_click, search_used
 * Missing/disabled config or missing posthog-js silently no-ops. */
(() => {
  'use strict';
  const meta = document.querySelector('meta[name="aj-analytics-config"]');
  if (!meta) return;
  let cfg;
  try { cfg = JSON.parse(meta.getAttribute('content') || ''); } catch (_) { return; }
  if (!cfg || typeof cfg.api_host !== 'string' || !/^https?:\/\//i.test(cfg.api_host)) return;
  if (typeof cfg.project_token !== 'string' || !/^phc_[A-Za-z0-9_-]{8,}$/.test(cfg.project_token) || /REPLACE|PLACEHOLDER|YOUR[_-]?TOKEN/i.test(cfg.project_token)) return;
  const ph = window.posthog;
  if (!ph || typeof ph.init !== 'function' || typeof ph.capture !== 'function') return;
  if (window.__ajAnalyticsReady) return;
  window.__ajAnalyticsReady = true;

  try {
    ph.init(cfg.project_token, {
      api_host: cfg.api_host,
      autocapture: false,
      capture_pageview: false,
      capture_pageleave: false,
      capture_dead_clicks: false,
      capture_heatmaps: false,
      capture_performance: false,
      capture_exceptions: false,
      disable_session_recording: true,
      disable_surveys: true,
      advanced_disable_feature_flags: true,
      person_profiles: 'identified_only',
    });
  } catch (_) { return; }

  const ALLOWED = { job_card_click: 1, apply_click: 1, search_used: 1 };
  function track(name, props) {
    if (!ALLOWED[name]) return;
    try { ph.capture(name, props || {}); } catch (_) {}
  }

  function slug(value) {
    return String(value || '').toLowerCase()
      .replace(/&/g, ' and ')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  function textOf(el, sel) {
    const node = el && el.querySelector ? el.querySelector(sel) : null;
    return node ? String(node.textContent || '').trim() : '';
  }

  function context(el) {
    const apply = el && el.closest ? el.closest('[data-apply-slug]') : null;
    if (apply) {
      return {
        jobId: apply.getAttribute('data-apply-slug') || '',
        company: apply.getAttribute('data-apply-company') || '',
      };
    }
    const card = el && el.closest ? el.closest('article.card[data-id]') : null;
    if (card) {
      return { jobId: card.getAttribute('data-id') || '', company: textOf(card, '.co') };
    }
    const main = el && el.closest ? el.closest('main[data-job-id]') : null;
    if (main) {
      return {
        jobId: main.getAttribute('data-job-id') || '',
        company: main.getAttribute('data-job-company') || '',
      };
    }
    const dlg = el && el.closest ? el.closest('[data-detail-dlg], dialog') : null;
    if (dlg) {
      const star = dlg.querySelector('[data-star]');
      return { jobId: star ? star.getAttribute('data-star') || '' : '', company: textOf(dlg, '.co') };
    }
    const item = el && el.closest ? el.closest('[data-job-id]') : null;
    if (item) {
      return {
        jobId: item.getAttribute('data-job-id') || '',
        company: item.getAttribute('data-company') || item.getAttribute('data-apply-company') || '',
      };
    }
    return { jobId: '', company: '' };
  }

  function isApplyLink(a) {
    if (!a) return false;
    if (a.hasAttribute('data-apply-slug') || a.classList.contains('btn-apply') || a.classList.contains('saved-apply-link')) return true;
    const href = a.getAttribute('href') || '';
    if (!/^https?:\/\//i.test(href)) return false;
    const label = String(a.textContent || '').trim();
    return /^apply\b/i.test(label) && (a.getAttribute('target') === '_blank' || /noopener/i.test(a.getAttribute('rel') || ''));
  }

  function filterLabel(el) {
    if (el.hasAttribute('data-mode')) return 'mode';
    if (el.hasAttribute('data-sen')) return 'seniority';
    if (el.hasAttribute('data-quick')) return 'quick_filter';
    if (el.hasAttribute('data-view')) return 'view';
    if (el.hasAttribute('data-reset')) return 'reset';
    if (el.hasAttribute('data-nav-view') || el.hasAttribute('data-nav-remote') || el.hasAttribute('data-nav-saved') || el.hasAttribute('data-nav-new')) return 'navigation_filter';
    if (el.hasAttribute('data-companies-sort')) return 'companies_sort';
    if (el.hasAttribute('data-days')) return 'verified_within_days';
    return 'filter';
  }

  function filterValue(el) {
    return el.getAttribute('data-quick') || el.getAttribute('data-mode') || el.getAttribute('data-sen') ||
      el.getAttribute('data-view') || el.getAttribute('data-days') || el.getAttribute('data-companies-sort') ||
      el.getAttribute('data-nav-remote') || el.getAttribute('data-nav-new') || el.getAttribute('data-nav-saved') ||
      el.getAttribute('data-nav-view') || 'reset';
  }

  document.addEventListener('click', function (event) {
    const target = event.target;
    if (!target || typeof target.closest !== 'function') return;
    const anchor = target.closest('a[href]');
    if (isApplyLink(anchor)) {
      const ctx = context(anchor);
      track('apply_click', { job_id: ctx.jobId, company_slug: slug(ctx.company) });
      return;
    }
    if (target.closest('[data-star]')) return;
    const card = target.closest('article.card[data-id]');
    if (card) {
      const ctx = context(card);
      track('job_card_click', { job_id: ctx.jobId, company_slug: slug(ctx.company), surface: 'browse_card' });
      return;
    }
    const item = target.closest('li[data-job-id]');
    if (item) {
      const ctx = context(item);
      track('job_card_click', { job_id: ctx.jobId, company_slug: ctx.company ? slug(ctx.company) : (item.getAttribute('data-company-slug') || ''), surface: 'jobs_list' });
      return;
    }
    const filter = target.closest('[data-mode],[data-sen],[data-quick],[data-view],[data-reset],[data-nav-view],[data-nav-remote],[data-nav-saved],[data-nav-new],#freshbar a[data-days],[data-companies-sort]');
    if (filter) {
      track('search_used', { surface: 'filter', filter: filterLabel(filter), value: filterValue(filter) });
    }
  }, true);

  let searchTimer = null;
  document.addEventListener('input', function (event) {
    const target = event.target;
    if (!target || typeof target.matches !== 'function') return;
    if (!target.matches('[data-q], input[type="search"], input[name="q"]')) return;
    window.clearTimeout(searchTimer);
    const query = String(target.value || '').trim().slice(0, 120);
    searchTimer = window.setTimeout(function () {
      track('search_used', { surface: 'search', query: query });
    }, 350);
  }, true);

  document.addEventListener('change', function (event) {
    const target = event.target;
    if (!target || typeof target.matches !== 'function') return;
    if (!target.matches('select[data-sort],select[data-topic],select[data-company],select[data-place],select[data-salary],select#sort,select#fcompany,select#floc,select#fsalary,select#fcategory,input[data-unsal],input[data-deep]')) return;
    const filter = target.getAttribute('data-sort') !== null ? 'sort'
      : target.getAttribute('data-topic') !== null ? 'topic'
      : target.getAttribute('data-company') !== null ? 'company'
      : target.getAttribute('data-place') !== null ? 'place'
      : target.getAttribute('data-salary') !== null ? 'salary'
      : target.hasAttribute('data-unsal') ? 'include_unlisted_salary'
      : target.hasAttribute('data-deep') ? 'deep_search'
      : target.id || 'filter';
    const value = target.type === 'checkbox' ? (target.checked ? 'on' : 'off') : String(target.value || '');
    track('search_used', { surface: 'filter', filter: filter, value: value });
  }, true);
})();
