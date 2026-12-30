(() => {
  const forms = document.querySelectorAll('[data-subscribe-form]');
  if (!forms.length) return;

  const EMAIL_RE = /^[^\s@<>,;]+@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/i;
  const INVALID_MESSAGE = 'That email address doesn’t look right. Check it and try again.';

  forms.forEach((form) => {
    const button = form.querySelector('button[type="submit"]');
    const email = form.querySelector('input[name="email"]');
    const honeypot = form.querySelector('input[name="website"]');
    const status = form.querySelector('[data-subscribe-status]');
    if (!button || !email || !status) return;

    function setStatus(message, state) {
      status.textContent = message || '';
      if (state) status.dataset.state = state;
      else delete status.dataset.state;
    }

    function clearError() {
      if (status.dataset.state === 'error') setStatus('', '');
      email.removeAttribute('aria-invalid');
    }

    email.addEventListener('input', clearError);

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const address = email.value.trim();
      if (!address) {
        setStatus('Enter your email address to subscribe.', 'error');
        email.setAttribute('aria-invalid', 'true');
        email.focus();
        return;
      }
      if (address.length > 254 || !EMAIL_RE.test(address)) {
        setStatus(INVALID_MESSAGE, 'error');
        email.setAttribute('aria-invalid', 'true');
        email.focus();
        return;
      }

      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
      setStatus('Subscribing…', '');

      try {
        const response = await fetch(form.action, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: address,
            website: honeypot ? honeypot.value : '',
          }),
        });
        let result = {};
        try { result = await response.json(); } catch (_) {}

        if (response.ok && result.subscribed === true) {
          form.reset();
          email.removeAttribute('aria-invalid');
          setStatus('You’re subscribed. We’ll email you when new verified roles go live.', 'success');
          return;
        }

        if (result.code === 'invalid_email_or_honeypot' || response.status === 400) {
          setStatus(INVALID_MESSAGE, 'error');
          email.setAttribute('aria-invalid', 'true');
          email.focus();
        } else if (response.status === 429) {
          setStatus('Too many signups from this connection in the last hour. Please try again later.', 'error');
        } else {
          setStatus('Email signup is unavailable right now. Please try again shortly, or follow new roles by RSS.', 'error');
        }
      } catch (_) {
        setStatus('Could not reach email signup. Check your connection and try again, or follow new roles by RSS.', 'error');
      } finally {
        button.disabled = false;
        button.removeAttribute('aria-busy');
      }
    });
  });
})();
