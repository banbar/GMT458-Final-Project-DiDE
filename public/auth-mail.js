/* Email recovery for pending DiDE accounts. Never handles passwords or tokens. */
(() => {
  'use strict';
  const card = document.getElementById('login-card');
  if (!card) return;
  const copy = {
    tr: ['Doğrulama e-postası gelmedi mi?', 'Kayıtlı e-posta adresin', 'Doğrulama e-postasını yeniden gönder', 'Gönderiliyor...', 'İstek tamamlanamadı. Biraz sonra tekrar deneyin.'],
    en: ['Verification email did not arrive?', 'Your registered email', 'Resend verification email', 'Sending...', 'Request failed. Please try again later.'],
    it: ['Email di verifica non ricevuta?', 'Email registrata', 'Invia di nuovo la verifica', 'Invio...', 'Richiesta non riuscita. Riprova piu tardi.']
  };
  const language = () => typeof getLanguage === 'function' ? String(getLanguage()).toLowerCase() : 'tr';
  const words = () => copy[language()] || copy.tr;
  const details = document.createElement('details');
  details.style.cssText = 'margin-top:14px;padding-top:10px;border-top:1px solid #ddd;';
  const summary = document.createElement('summary');
  summary.style.cursor = 'pointer';
  const label = document.createElement('label');
  label.htmlFor = 'verification-email';
  const email = document.createElement('input');
  email.type = 'email'; email.id = 'verification-email'; email.autocomplete = 'email';
  email.maxLength = 254; email.placeholder = 'name@example.com';
  const button = document.createElement('button');
  button.type = 'button'; button.id = 'btn-resend-verification'; button.className = 'btn';
  button.style.marginTop = '8px';
  const message = document.createElement('p');
  message.id = 'verification-message'; message.setAttribute('role', 'status');
  message.setAttribute('aria-live', 'polite'); message.style.cssText = 'font-size:13px;margin-top:8px;';
  function render() { const w = words(); summary.textContent = w[0]; label.textContent = w[1]; button.textContent = w[2]; }
  details.append(summary, label, email, button, message); card.append(details); render();
  window.addEventListener('languagechange', render);
  details.addEventListener('toggle', () => {
    const candidate = document.getElementById('login-user')?.value || document.getElementById('reg-email')?.value || '';
    if (!email.value && candidate.includes('@')) email.value = candidate;
  });
  button.addEventListener('click', async () => {
    if (!email.value.trim() || !email.reportValidity()) { email.focus(); return; }
    button.disabled = true; button.textContent = words()[3]; message.textContent = '';
    try {
      const response = await fetch('/api/auth/verify/resend', { method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.value.trim(), lang: language() }) });
      const result = await response.json().catch(() => ({}));
      message.textContent = result.message || words()[4];
      message.style.color = response.ok ? '#206354' : '#a33424';
    } catch { message.textContent = words()[4]; message.style.color = '#a33424'; }
    finally { button.disabled = false; button.textContent = words()[2]; }
  });
})();
