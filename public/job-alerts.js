(() => {
  const form = document.querySelector('#job-alerts-form');
  const button = document.querySelector('#alert-submit');
  const status = document.querySelector('#alert-status');
  const email = document.querySelector('#alert-email');

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    button.disabled = true;
    status.textContent = 'Saving your signup…';

    try {
      const response = await fetch(form.action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.value,
          consent: document.querySelector('#alert-consent').checked,
          website: document.querySelector('#alert-website').value,
        }),
      });
      const result = await response.json();
      if (response.ok && result.subscribed === true) {
        form.reset();
        status.textContent = 'Your signup was saved.';
      } else if (result.code === 'invalid_email_or_consent') {
        status.textContent = 'Check your email address and consent, then try again.';
        email.focus();
      } else {
        status.textContent = 'Email signup is unavailable right now. You can follow new roles by RSS below.';
      }
    } catch {
      status.textContent = 'Could not reach email signup. Try again or follow new roles by RSS below.';
    } finally {
      button.disabled = false;
    }
  });
  button.disabled = false;
})();
