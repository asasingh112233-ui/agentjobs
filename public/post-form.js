/* AgentJobs employer submission form. No backend, no accounts: on submit the
 * form composes an email draft the employer sends from their own mail client
 * (the same inbox the board publishes as its contact). Validation is local;
 * nothing is sent by the site and nothing is auto-published. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var INBOX = 'asasingh112233@fo.wajo.ai';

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

  function bodyText(d) {
    var lines = [
      'AgentJobs job submission (via /post)',
      '',
      'Company: ' + d.company,
      'Job title: ' + d.title,
      'ATS posting URL: ' + d.url,
      'Work mode: ' + d.mode,
    ];
    if (d.location) lines.push('Location: ' + d.location);
    if (d.email) lines.push('Reply-to email: ' + d.email);
    if (d.notes) lines.push('', 'Notes: ' + d.notes);
    lines.push('', 'Sent from the /post form on agent-jobs.pages.dev.');
    return lines.join('\n');
  }

  function mailto(d) {
    return 'mailto:' + INBOX
      + '?subject=' + encodeURIComponent('AgentJobs job submission: ' + d.company + ' — ' + d.title)
      + '&body=' + encodeURIComponent(bodyText(d));
  }

  function onSubmit(e) {
    e.preventDefault();
    var d = draft();
    if (!validate(d)) { status('Fix the highlighted fields and try again.', true); return; }
    /* The visitor sends the email themselves from their own mail client —
     * the site never sends anything and says so. */
    window.location.href = mailto(d);
    status('Your email app should now show the draft addressed to ' + INBOX
      + '. Send it from there and a human will review it — nothing is listed until the apply link checks out.');
  }

  function onCopy() {
    var d = draft();
    if (!validate(d)) { status('Fix the highlighted fields, then copy the draft.', true); return; }
    var text = 'To: ' + INBOX + '\nSubject: AgentJobs job submission: ' + d.company + ' — ' + d.title + '\n\n' + bodyText(d);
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

  var form = $('post-form');
  if (form) form.addEventListener('submit', onSubmit);
  var copy = $('post-copy');
  if (copy) copy.addEventListener('click', onCopy);
})();
