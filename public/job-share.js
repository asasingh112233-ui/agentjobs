/* Native Web Share API button for static job pages. Browsers without the
   share sheet (most desktops) fall back to copying the canonical role URL.
   PostHog gets a `share` event only when analytics is enabled and the share
   actually completes, matching the `job_apply_clicked` gating on the board. */
(function () {
  var SHARE_LABEL = 'Share role';
  var COPIED_LABEL = 'Link copied';
  var SHARED_LABEL = 'Shared';

  function trackShare(button, method) {
    if (!document.querySelector('meta[name="aj-posthog"]')) return;
    var ph = window.posthog;
    if (!ph || typeof ph.capture !== 'function') return;
    ph.capture('share', {
      job_slug: button.getAttribute('data-job-slug') || '',
      company: button.getAttribute('data-job-company') || '',
      method: method
    });
  }

  function legacyCopy(text) {
    var area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    var ok = false;
    try {
      area.select();
      ok = document.execCommand('copy');
    } catch (_) {
      ok = false;
    }
    if (area.parentNode) area.parentNode.removeChild(area);
    return ok;
  }

  function copyLink(url) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      return navigator.clipboard.writeText(url).then(function () {
        return true;
      }, function () {
        return legacyCopy(url);
      });
    }
    return Promise.resolve(legacyCopy(url));
  }

  function feedback(button, message, label) {
    var labelEl = button.querySelector('[data-share-label]');
    var status = document.getElementById('share-status');
    if (labelEl) labelEl.textContent = label;
    if (status) status.textContent = message;
    button.classList.add('is-done');
    window.clearTimeout(button.__ajShareTimer);
    button.__ajShareTimer = window.setTimeout(function () {
      if (labelEl) labelEl.textContent = SHARE_LABEL;
      if (status) status.textContent = '';
      button.classList.remove('is-done');
    }, 2200);
  }

  async function handleShare(event) {
    var button = event.currentTarget;
    if (!button || button.dataset.shareBusy === '1') return;
    button.dataset.shareBusy = '1';
    var url = button.getAttribute('data-share-url') || window.location.href;
    var title = button.getAttribute('data-share-title') || document.title;
    var text = button.getAttribute('data-share-text') || title;
    try {
      if (typeof navigator.share === 'function') {
        try {
          await navigator.share({ title: title, text: text, url: url });
        } catch (err) {
          if (err && err.name === 'AbortError') return;
          if (await copyLink(url)) {
            trackShare(button, 'copy');
            feedback(button, 'Link copied to clipboard', COPIED_LABEL);
          } else {
            feedback(button, 'Could not copy link \u2014 copy the URL from your browser address bar', SHARE_LABEL);
          }
          return;
        }
        trackShare(button, 'native');
        feedback(button, 'Role shared', SHARED_LABEL);
        return;
      }
      if (await copyLink(url)) {
        trackShare(button, 'copy');
        feedback(button, 'Link copied to clipboard', COPIED_LABEL);
      } else {
        feedback(button, 'Could not copy link \u2014 copy the URL from your browser address bar', SHARE_LABEL);
      }
    } finally {
      delete button.dataset.shareBusy;
    }
  }

  function wire() {
    var buttons = document.querySelectorAll('[data-share-job]');
    for (var i = 0; i < buttons.length; i++) {
      if (buttons[i].dataset.shareBound === '1') continue;
      buttons[i].dataset.shareBound = '1';
      buttons[i].addEventListener('click', handleShare);
    }
  }

  window.__ajJobShare = { wire: wire, handleShare: handleShare };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', wire);
  } else {
    wire();
  }
})();
