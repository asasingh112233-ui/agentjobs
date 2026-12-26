(() => {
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

  const EMAIL_RE = /^[^\s@<>,;]+@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/i;
  const INVALID_MESSAGE = 'That email address doesn’t look right. Check it and try again.';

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
})();
