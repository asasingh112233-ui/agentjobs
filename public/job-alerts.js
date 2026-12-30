(() => {
  const EMAIL_RE = /^[^\s@<>,;]+@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/i;
  const INVALID_MESSAGE = 'That email address doesn’t look right. Check it and try again.';

  function initSignupForm() {
    const form = document.querySelector('#job-alerts-form');
    const button = document.querySelector('#alert-submit');
    const status = document.querySelector('#alert-status');
    const email = document.querySelector('#alert-email');
    const consent = document.querySelector('#alert-consent');
    const weekly = document.querySelector('#alert-weekly');
    const honeypot = document.querySelector('#alert-website');
    const success = document.querySelector('#alert-success');
    const successEmail = document.querySelector('#alert-success-email');
    if (!form || !button || !status || !email || !consent) return;

    function setStatus(message, isError) {
      status.textContent = message || '';
      if (isError && message) status.dataset.state = 'error';
      else delete status.dataset.state;
    }

    function validate() {
      const address = email.value.trim();
      if (!address) {
        setStatus('Enter your email address to sign up.', true);
        email.focus();
        return null;
      }
      if (address.length > 254 || !EMAIL_RE.test(address)) {
        setStatus(INVALID_MESSAGE, true);
        email.focus();
        return null;
      }
      if (!consent.checked) {
        setStatus('Tick the consent box so we know we may email you.', true);
        consent.focus();
        return null;
      }
      return address;
    }

    function clearError() {
      if (status.textContent) setStatus('', false);
    }

    email.addEventListener('input', clearError);
    consent.addEventListener('change', clearError);

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const address = validate();
      if (!address) return;

      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
      setStatus('Saving your signup…', false);

      try {
        const response = await fetch(form.action, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: address,
            consent: consent.checked,
            weekly: weekly ? weekly.checked : false,
            website: honeypot ? honeypot.value : '',
          }),
        });
        let result = {};
        try { result = await response.json(); } catch (_) {}

        if (response.ok && result.subscribed === true) {
          form.reset();
          setStatus('', false);
          if (success) {
            if (successEmail) successEmail.textContent = address;
            form.hidden = true;
            success.hidden = false;
            if (typeof success.focus === 'function') success.focus();
          } else {
            setStatus('You’re on the list. We’ll email you when new verified roles go live.', false);
          }
          return;
        }

        if (result.code === 'invalid_email_or_consent') {
          setStatus('Check your email address and consent, then try again.', true);
          email.focus();
        } else if (response.status === 429) {
          setStatus('Too many signups from this connection in the last hour. Please try again later.', true);
        } else {
          setStatus('Email signup is unavailable right now. Please try again shortly, or follow new roles by RSS below.', true);
        }
      } catch (_) {
        setStatus('Could not reach email signup. Check your connection and try again, or follow new roles by RSS below.', true);
      } finally {
        button.disabled = false;
        button.removeAttribute('aria-busy');
      }
    });

    button.disabled = false;
  }

  function initKeywordForm() {
    const form = document.querySelector('#keyword-alerts-form');
    const button = document.querySelector('#keyword-alerts-submit');
    const status = document.querySelector('#keyword-alerts-status');
    const email = document.querySelector('#keyword-alerts-email');
    const keywords = document.querySelector('#keyword-alerts-keywords');
    const specialty = document.querySelector('#keyword-alerts-specialty');
    const remote = document.querySelector('#keyword-alerts-remote');
    const honeypot = document.querySelector('#keyword-alerts-website');
    const success = document.querySelector('#keyword-alerts-success');
    const successEmail = document.querySelector('#keyword-alerts-success-email');
    const successSummary = document.querySelector('#keyword-alerts-success-summary');
    if (!form || !button || !status || !email || !keywords) return;

    function setStatus(message, isError) {
      status.textContent = message || '';
      if (isError && message) status.dataset.state = 'error';
      else delete status.dataset.state;
    }

    function validate() {
      const address = email.value.trim();
      if (!address) {
        setStatus('Enter your email address to save this alert.', true);
        email.focus();
        return null;
      }
      if (address.length > 254 || !EMAIL_RE.test(address)) {
        setStatus(INVALID_MESSAGE, true);
        email.focus();
        return null;
      }
      const terms = keywords.value.trim().replace(/\s+/g, ' ');
      if (!terms) {
        setStatus('Enter at least one keyword, such as evals or Python.', true);
        keywords.focus();
        return null;
      }
      return { address, keywords: terms };
    }

    function clearError() {
      if (status.textContent) setStatus('', false);
    }

    email.addEventListener('input', clearError);
    keywords.addEventListener('input', clearError);

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const values = validate();
      if (!values) return;

      const specialtyValue = specialty ? specialty.value : '';
      const specialtyLabel = specialty && specialty.selectedOptions && specialty.selectedOptions[0]
        ? specialty.selectedOptions[0].textContent
        : '';
      const remoteOnly = !!(remote && remote.checked);

      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
      setStatus('Saving your keyword alert…', false);

      try {
        const response = await fetch(form.action, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: values.address,
            keywords: values.keywords,
            remote: remoteOnly,
            specialty: specialtyValue,
            website: honeypot ? honeypot.value : '',
          }),
        });
        let result = {};
        try { result = await response.json(); } catch (_) {}

        if (response.ok && result.saved === true) {
          const summaryBits = [values.keywords];
          if (remoteOnly) summaryBits.push('remote only');
          if (specialtyValue && specialtyLabel) summaryBits.push(specialtyLabel);
          form.reset();
          setStatus('', false);
          if (success) {
            if (successEmail) successEmail.textContent = values.address;
            if (successSummary) successSummary.textContent = summaryBits.join(' · ');
            form.hidden = true;
            success.hidden = false;
            if (typeof success.focus === 'function') success.focus();
          } else {
            setStatus('Keyword alert saved.', false);
          }
          return;
        }

        if (response.status === 400) {
          setStatus(result.code === 'invalid_keywords'
            ? 'Enter at least one keyword (letters or numbers), then try again.'
            : 'Check your email address and keywords, then try again.', true);
        } else if (response.status === 429) {
          setStatus('Too many saved searches from this connection in the last hour. Please try again later.', true);
        } else {
          setStatus('Keyword alerts are unavailable right now. Please try again shortly.', true);
        }
      } catch (_) {
        setStatus('Could not reach keyword alerts. Check your connection and try again.', true);
      } finally {
        button.disabled = false;
        button.removeAttribute('aria-busy');
      }
    });
  }

  initSignupForm();
  initKeywordForm();
})();
