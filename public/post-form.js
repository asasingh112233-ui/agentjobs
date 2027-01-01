/* AgentJobs employer submission form. No backend, no accounts: on submit the
 * form either composes an email draft the employer sends from their own mail
 * client (Standard listing), or routes a Featured placement through a
 * server-created checkout (Razorpay only when the build flag enables it and
 * the server has keys; otherwise the same email draft). Validation is local;
 * nothing is sent by the site and nothing is auto-published. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var INBOX = 'asasingh112233@fo.wajo.ai';
  var STASH_KEY = 'aj-featured-draft';
  var ORDER_KEY = 'aj-featured-order';

  /* A legacy share link may still point at the old hash route (#/post). */
  try {
    if (/^#\//.test(window.location.hash)) {
      window.history.replaceState(null, '', window.location.pathname);
    }
  } catch (e) {}

  function status(msg, isError) {
    var el = $('post-status');
    if (!el) return;
    el.textContent = msg;
    el.style.color = isError ? 'var(--live, #b3261e)' : '';
  }

  function setErr(id, msg) {
    var field = $(id);
    var err = $(id + '-err');
    if (!field || !err) return;
    if (msg) {
      err.textContent = msg;
      err.hidden = false;
      field.setAttribute('aria-invalid', 'true');
    } else {
      err.textContent = '';
      err.hidden = true;
      field.removeAttribute('aria-invalid');
    }
  }

  function readConfig() {
    var cfg = { dodoPaymentLinkUrl: '', razorpayCheckoutEnabled: false, featuredPriceLabel: '$49 · 30 days' };
    ['post-config', 'agentjobs-config'].forEach(function (id) {
      var el = $(id);
      if (!el || !el.textContent) return;
      try {
        var parsed = JSON.parse(el.textContent);
        if (parsed && typeof parsed === 'object') {
          if (parsed.dodoPaymentLinkUrl !== undefined) cfg.dodoPaymentLinkUrl = String(parsed.dodoPaymentLinkUrl || '');
          if (parsed.featuredPriceLabel !== undefined) cfg.featuredPriceLabel = String(parsed.featuredPriceLabel || cfg.featuredPriceLabel);
          if (parsed.razorpayCheckoutEnabled !== undefined) cfg.razorpayCheckoutEnabled = parsed.razorpayCheckoutEnabled === true;
        }
      } catch (e) {}
    });
    return cfg;
  }
  var CONFIG = readConfig();

  /* Payment state is NEVER taken from the URL. Query params such as
     payment_status / payment_id are user-controlled and prove nothing; the
     only record of a completed checkout lives with the provider (webhook ->
     server database). A stashed draft in sessionStorage is the only return
     signal, and it only restores the employer's own form fields. */

  /* Known hiring-system hosts: a direct posting on one of these gets a green
     tick while typing. A careers home page (a careers/jobs path on a plain
     company domain) gets a soft warning. Everything else stays neutral. */
  var ATS_HOSTS = [
    /(^|\.)ashbyhq\.com$/i,
    /(^|\.)greenhouse\.io$/i,
    /(^|\.)lever\.co$/i,
    /(^|\.)workable\.com$/i,
    /(^|\.)smartrecruiters\.com$/i
  ];

  function classifyUrl(v) {
    var s = String(v || '').trim();
    if (!s) return '';
    try {
      var u = new URL(s);
      var host = u.hostname.toLowerCase();
      var path = u.pathname.toLowerCase();
      for (var i = 0; i < ATS_HOSTS.length; i++) {
        if (ATS_HOSTS[i].test(host)) return 'ok';
      }
      if (/(^|\/)(careers|jobs|join)(\/|$)/.test(path) || /^careers?\./.test(host) || /^jobs?\./.test(host)) return 'warn';
      return '';
    } catch (e) { return ''; }
  }

  function renderUrlCheck() {
    var el = $('pf-url-check');
    if (!el) return;
    var verdict = classifyUrl($('pf-url') && $('pf-url').value);
    el.className = 'post-url-check';
    if (verdict === 'ok') {
      el.textContent = '\u2713 Looks like a direct ATS posting link.';
      el.className = 'post-url-check url-ok';
    } else if (verdict === 'warn') {
      el.textContent = 'That looks like a careers home page. Paste the link to the actual posting.';
      el.className = 'post-url-check url-warn';
    } else {
      el.textContent = '';
    }
  }

  function safeUrl(v) {
    try {
      var u = new URL(String(v || '').trim());
      return (u.protocol === 'https:' || u.protocol === 'http:') ? u.href : '';
    } catch (e) { return ''; }
  }

  /* Only the payment provider's own hosted checkout domains may be opened.
     Everything the server returns is checked against this list. */
  var PROVIDER_HOSTS = /^(rzp\.io|([a-z0-9-]+\.)*razorpay\.com)$/i;
  function isProviderCheckoutUrl(v) {
    try {
      var u = new URL(String(v || '').trim());
      return u.protocol === 'https:' && PROVIDER_HOSTS.test(u.hostname);
    } catch (e) { return false; }
  }

  /* A checkout already created for a draft is tracked in sessionStorage,
     bound to that exact draft by a fingerprint: another role never reuses
     another role's checkout, and submitting a different role starts a fresh
     order instead. The marker expires after 24 hours. */
  function draftFingerprint(d) {
    return [d.company, d.title, d.url, d.mode, d.location]
      .map(function (v) { return String(v || '').trim().toLowerCase(); })
      .join('|');
  }

  function readOrderMarker(fp) {
    try {
      var m = JSON.parse(sessionStorage.getItem(ORDER_KEY) || 'null');
      if (m && m.checkoutUrl && m.fp === fp && Date.now() - Number(m.at || 0) < 86400000) return m;
    } catch (e) {}
    return null;
  }

  function saveOrderMarker(fp, orderRef, checkoutUrl) {
    try { sessionStorage.setItem(ORDER_KEY, JSON.stringify({ fp: fp, orderRef: orderRef, checkoutUrl: checkoutUrl, at: Date.now() })); } catch (e) {}
  }

  var orderInFlight = false;

  /* Pending-verification display for a returning employer. Nothing here
     claims a payment: status comes from the server's order record, which the
     webhook fills only after Razorpay confirms a captured USD 49 payment. */
  function checkPendingOrder() {
    var d = draft();
    var fp = draftFingerprint(d);
    var marker = readOrderMarker(fp);
    if (!marker || !isProviderCheckoutUrl(marker.checkoutUrl) || !marker.orderRef) return;
    var pendingMsg = 'Featured order ' + marker.orderRef + ' is awaiting payment verification. Your draft is saved with the order, so the listing email is optional now. Nothing is published until the payment is verified and a human reviews it.';
    var paidMsg = 'Payment received for order ' + marker.orderRef + '. It goes through the same human review before the listing goes live; the listing email is optional now since the draft is saved with the order.';
    status(pendingMsg);
    fetch('/api/featured-order?ref=' + encodeURIComponent(marker.orderRef))
      .then(function (res) { return res && res.ok ? res.json() : null; })
      .then(function (data) {
        if (data && data.status === 'paid') { status(paidMsg); return; }
        showResumeLink(marker, pendingMsg);
      })
      .catch(function () { showResumeLink(marker, pendingMsg); });
  }

  function showResumeLink(marker, msg) {
    status(msg);
    var el = $('post-status');
    if (!el) return;
    var a = document.createElement('a');
    a.href = marker.checkoutUrl;
    a.textContent = 'Resume secure checkout (same order, no second charge)';
    el.appendChild(document.createElement('br'));
    el.appendChild(a);
  }

  function draft() {
    return {
      company: String($('pf-company') && $('pf-company').value || '').trim(),
      title: String($('pf-title') && $('pf-title').value || '').trim(),
      url: String($('pf-url') && $('pf-url').value || '').trim(),
      mode: String($('pf-mode') && $('pf-mode').value || '').trim(),
      location: String($('pf-location') && $('pf-location').value || '').trim(),
      email: String($('pf-email') && $('pf-email').value || '').trim(),
      notes: String($('pf-notes') && $('pf-notes').value || '').trim(),
    };
  }

  function validate(d) {
    var ok = true;
    var firstBad = null;
    function bad(id, msg) {
      setErr(id, msg);
      ok = false;
      if (!firstBad) firstBad = $(id);
    }
    setErr('pf-company', ''); setErr('pf-title', ''); setErr('pf-url', ''); setErr('pf-mode', ''); setErr('pf-email', '');
    if (!d.company) bad('pf-company', 'Add the company name.');
    if (!d.title) bad('pf-title', 'Add the job title.');
    var urlOk = false;
    try {
      var u = new URL(d.url);
      urlOk = (u.protocol === 'https:' || u.protocol === 'http:') && !!u.hostname;
    } catch (e) { urlOk = false; }
    if (!d.url) bad('pf-url', 'Add the direct ATS posting URL.');
    else if (!urlOk) bad('pf-url', 'That does not look like a URL — paste the full https:// link to the posting.');
    if (!d.mode) bad('pf-mode', 'Choose the work mode.');
    if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) bad('pf-email', 'That email address looks incomplete — or leave it blank.');
    if (!ok && firstBad) firstBad.focus();
    return ok;
  }

  function currentTier() {
    var checked = document.querySelector('input[name="tier"]:checked');
    return (checked && checked.value === 'featured') ? 'featured' : 'free';
  }

  function setTierUI() {
    var tier = currentTier();
    var btn = $('post-submit');
    var note = $('post-submit-note');
    if (!btn) return;
    var payHref = safeUrl(CONFIG.dodoPaymentLinkUrl);
    if (tier === 'featured') {
      if (CONFIG.razorpayCheckoutEnabled) {
        btn.textContent = 'Pay $49 for Featured';
        if (note) note.textContent = 'Opens Razorpay\u2019s secure checkout. Card details go to Razorpay, never to this site. The listing still goes live only after the same human review.';
      } else {
        btn.textContent = payHref ? 'Continue to Featured checkout' : 'Send Featured for review';
        if (note) note.textContent = payHref
          ? 'Opens the secure checkout. Come back here after paying.'
          : 'Opens your email app. You send the email from there. Online checkout is not active yet while international (USD) activation is pending, so the draft requests Featured placement by email.';
      }
    } else {
      btn.textContent = 'Send for review';
      if (note) note.textContent = 'Opens your email app. You send the email from there.';
    }
    updatePreview();
  }

  /* Location is only relevant when the role is not fully remote: the field
     stays visible for Hybrid and On-site and folds away for Remote (any
     typed value is kept, just hidden). */
  function syncLocation() {
    var wrap = $('pf-location-wrap');
    var mode = ($('pf-mode') && $('pf-mode').value) || '';
    if (wrap) wrap.hidden = !(mode === 'Hybrid' || mode === 'On-site');
    updatePreview();
  }

  /* Live preview of how the listing will read on the board. */
  function updatePreview() {
    var d = draft();
    function put(id, v, fallback) {
      var el = $(id);
      if (el) el.textContent = v || fallback;
    }
    put('pv-title', d.title, 'Your role title');
    put('pv-company', d.company, 'Company');
    put('pv-mode', d.mode, 'Work mode');
    var pvLoc = $('pv-location');
    if (pvLoc) {
      pvLoc.textContent = d.location || '';
      pvLoc.hidden = !d.location;
    }
    var pvTier = $('pv-tier');
    if (pvTier) {
      var featured = currentTier() === 'featured';
      pvTier.textContent = featured ? 'Featured' : 'Standard';
      pvTier.className = featured ? 'pv-featured' : '';
    }
  }

  function featuredHeaderLines() {
    var payHref = safeUrl(CONFIG.dodoPaymentLinkUrl);
    var lines = [
      'Listing tier: Featured (' + String(CONFIG.featuredPriceLabel || '$49 · 30 days') + ')',
      'Payment link: ' + (payHref || 'Requested via email'),
    ];
    return lines;
  }

  function bodyText(d, tier) {
    var lines = ['AgentJobs job submission (via /post)', ''];
    if (tier === 'featured') lines = lines.concat(featuredHeaderLines(), ['']);
    lines = lines.concat([
      'Company: ' + d.company,
      'Job title: ' + d.title,
      'ATS posting URL: ' + d.url,
      'Work mode: ' + d.mode,
    ]);
    if (d.location) lines.push('Location: ' + d.location);
    if (d.email) lines.push('Reply-to email: ' + d.email);
    if (d.notes) lines.push('', 'Notes: ' + d.notes);
    lines.push('', 'Sent from the /post form on agent-jobs.pages.dev.');
    return lines.join('\n');
  }

  function mailto(d, tier) {
    var subject = tier === 'featured'
      ? '[AgentJobs FEATURED listing] ' + d.company + ' — ' + d.title
      : 'AgentJobs job submission: ' + d.company + ' — ' + d.title;
    return 'mailto:' + INBOX
      + '?subject=' + encodeURIComponent(subject)
      + '&body=' + encodeURIComponent(bodyText(d, tier));
  }

  /* After the draft is handed to the mail client the form swaps for a
     thank-you screen: the employer can browse the board or reset the form to
     post another role. Nothing is sent by the site at any point. */
  function showThanks(note) {
    var form = $('post-form');
    var thanks = $('post-thanks');
    var thanksNote = $('post-thanks-note');
    if (!form || !thanks || !thanksNote) { status(note); return; }
    thanksNote.textContent = note;
    form.hidden = true;
    thanks.hidden = false;
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, 0); }
  }

  function sendDraft(d, tier, note) {
    /* The visitor sends the email themselves from their own mail client —
     * the site never sends anything and says so. */
    window.location.href = mailto(d, tier);
    showThanks(note);
  }

  async function onSubmit(e) {
    e.preventDefault();
    var d = draft();
    if (!validate(d)) { status('Fix the highlighted fields and try again.', true); return; }
    var tier = currentTier();
    if (tier === 'free') {
      sendDraft(d, tier, 'Your email app should now show the draft addressed to ' + INBOX
        + '. Send it from there and a human will review it. Nothing is listed until the apply link checks out.');
      return;
    }
    if (CONFIG.razorpayCheckoutEnabled) {
      var fp = draftFingerprint(d);
      var marker = readOrderMarker(fp);
      if (marker && isProviderCheckoutUrl(marker.checkoutUrl)) {
        try { sessionStorage.setItem(STASH_KEY, JSON.stringify(d)); } catch (eStash0) {}
        /* No automatic navigation back to the charge page: show the order's
           verified status with a resume link instead. */
        checkPendingOrder();
        return;
      }
      if (orderInFlight) return;
      orderInFlight = true;
      var submitBtn = $('post-submit');
      if (submitBtn) submitBtn.disabled = true;
      try {
        var res = await fetch('/api/featured-order', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(d),
        });
        if (res && res.ok) {
          var data = null;
          try { data = await res.json(); } catch (eJson) {}
          var dest = data && data.checkoutUrl ? String(data.checkoutUrl) : '';
          if (isProviderCheckoutUrl(dest)) {
            saveOrderMarker(fp, data && data.orderRef ? String(data.orderRef) : '', dest);
            try { sessionStorage.setItem(STASH_KEY, JSON.stringify(d)); } catch (eStash) {}
            window.location.assign(dest);
            status('Opening Razorpay\u2019s secure checkout. Card details go to Razorpay. Come back to this page after paying; the order status shows here.');
            return;
          }
        }
      } catch (eFetch) {
      } finally {
        orderInFlight = false;
        if (submitBtn) submitBtn.disabled = false;
      }
      status('Online checkout is not accepting orders right now. The draft can still request Featured by email.', true);
    }
    var payHref = safeUrl(CONFIG.dodoPaymentLinkUrl);
    if (payHref) {
      try { sessionStorage.setItem(STASH_KEY, JSON.stringify(d)); } catch (e2) {}
      var params = new URLSearchParams();
      params.set('redirect_url', window.location.origin + '/post');
      if (d.title) params.set('metadata_title', d.title);
      if (d.company) params.set('metadata_company', d.company);
      if (d.url) params.set('metadata_apply_url', d.url);
      window.location.assign(payHref + (payHref.indexOf('?') >= 0 ? '&' : '?') + params.toString());
      status('Opening the secure Dodo Payments checkout — come back to this page after paying and send the listing email to finish.');
      return;
    }
    sendDraft(d, tier, 'No direct checkout link is active yet, so the draft requests Featured placement by email instead. Send it from your mail client and we will confirm availability before asking for payment.');
  }

  function onCopy() {
    var d = draft();
    if (!validate(d)) { status('Fix the highlighted fields, then copy the draft.', true); return; }
    var tier = currentTier();
    var subject = tier === 'featured'
      ? '[AgentJobs FEATURED listing] ' + d.company + ' — ' + d.title
      : 'AgentJobs job submission: ' + d.company + ' — ' + d.title;
    var text = 'To: ' + INBOX + '\nSubject: ' + subject + '\n\n' + bodyText(d, tier);
    var done = function () { status('Draft copied. Paste it into an email to ' + INBOX + '.'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallback(); });
    } else { fallback(); }
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'absolute';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); done(); } catch (err) { status('Copy failed — select the text manually.', true); }
      document.body.removeChild(ta);
    }
  }

  /* Returns from checkout restore the employer's OWN stashed fields only.
     Nothing about payment is claimed here: proof comes from the provider's
     webhook records server-side, never from anything this page can read. */
  function restoreStashedDraft() {
    var stashed = null;
    try { stashed = JSON.parse(sessionStorage.getItem(STASH_KEY) || 'null'); } catch (e) { stashed = null; }
    if (!stashed || typeof stashed !== 'object') return;
    var feat = document.querySelector('input[name="tier"][value="featured"]');
    if (feat) feat.checked = true;
    try {
      var map = { company: 'pf-company', title: 'pf-title', url: 'pf-url', mode: 'pf-mode', location: 'pf-location', email: 'pf-email', notes: 'pf-notes' };
      Object.keys(map).forEach(function (k) {
        var el = $(map[k]);
        if (el && stashed[k]) el.value = stashed[k];
      });
      sessionStorage.removeItem(STASH_KEY);
    } catch (e) {}
    status('Your listing details are restored. Send the listing email to finish; the Featured mark is applied only after the same review and the payment is confirmed from the provider\'s records, not from this page.');
  }

  function resetForAnother() {
    var form = $('post-form');
    var thanks = $('post-thanks');
    if (form && form.reset) form.reset();
    var freeRadio = document.querySelector('input[name="tier"][value="free"]');
    if (freeRadio) freeRadio.checked = true;
    ['pf-company', 'pf-title', 'pf-url', 'pf-mode', 'pf-email'].forEach(function (id) { setErr(id, ''); });
    var check = $('pf-url-check');
    if (check) { check.textContent = ''; check.className = 'post-url-check'; }
    if ($('post-status')) { $('post-status').textContent = ''; $('post-status').style.color = ''; }
    if (form) form.hidden = false;
    if (thanks) thanks.hidden = true;
    setTierUI();
    syncLocation();
    renderUrlCheck();
    var first = $('pf-company');
    if (first) first.focus();
  }

  var form = $('post-form');
  if (form) form.addEventListener('submit', onSubmit);
  var copy = $('post-copy');
  if (copy) copy.addEventListener('click', onCopy);
  var again = $('post-again');
  if (again) again.addEventListener('click', resetForAnother);

  Array.prototype.forEach.call(document.querySelectorAll('input[name="tier"]'), function (r) {
    r.addEventListener('change', setTierUI);
  });

  ['pf-company', 'pf-title', 'pf-location', 'pf-email', 'pf-notes'].forEach(function (id) {
    var el = $(id);
    if (el) el.addEventListener('input', updatePreview);
  });
  var urlInput = $('pf-url');
  if (urlInput) urlInput.addEventListener('input', function () { renderUrlCheck(); updatePreview(); });
  var modeSelect = $('pf-mode');
  if (modeSelect) modeSelect.addEventListener('change', syncLocation);

  restoreStashedDraft();
  setTierUI();
  syncLocation();
  renderUrlCheck();
  checkPendingOrder();
})();
