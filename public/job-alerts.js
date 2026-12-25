(() => {
  const form = document.querySelector('#job-alerts-form');
  const button = document.querySelector('#alert-submit');
  const status = document.querySelector('#alert-status');
  const email = document.querySelector('#alert-email');
  const consent = document.querySelector('#alert-consent');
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
    if (status.textContent) setStat