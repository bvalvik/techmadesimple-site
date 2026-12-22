// Sign-up form for the gated how-to section.
(() => {
  const form = document.getElementById('signup-form');
  if (!form) return;
  const msg = document.getElementById('form-msg');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    msg.textContent = '';
    msg.className = 'form-msg';

    const body = {
      first_name: form.first_name.value.trim(),
      email: form.email.value.trim(),
      consent: form.consent.checked,
      website: form.website.value.trim(),
      source: 'techmadesimple-site',
    };

    if (!body.first_name) { msg.textContent = 'Please enter your first name.'; msg.classList.add('err'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(body.email)) {
      msg.textContent = 'Please enter a valid email address.'; msg.classList.add('err'); return;
    }

    const btn = form.querySelector('button');
    btn.disabled = true;
    btn.textContent = 'Checking…';

    try {
      const res = await fetch('/api/signup', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || !out.ok) {
        msg.textContent = out.error || 'Something went wrong. Please try again.';
        msg.classList.add('err');
      } else {
        msg.textContent = out.returning ? 'Welcome back — opening the articles…' : 'You are in — opening the articles…';
        msg.classList.add('ok');
        const want = new URLSearchParams(window.location.search).get('next');
        window.location.href = (want && want.startsWith('/') && !want.startsWith('//')) ? want : (out.next || '/how-tos/');
        return;
      }
    } catch {
      msg.textContent = 'Could not reach the server. Please try again.';
      msg.classList.add('err');
    }
    btn.disabled = false;
    btn.textContent = 'Get access';
  });
})();
