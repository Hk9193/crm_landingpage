'use strict';

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const hasFinePointer = window.matchMedia('(hover: hover) and (pointer: fine)');

function wireTabs(container, activate) {
  const tabs = [...container.querySelectorAll('[role="tab"]')];
  function select(tab, focus) {
    if (tab.getAttribute('aria-selected') !== 'true') {
      for (const item of tabs) {
        item.setAttribute('aria-selected', String(item === tab));
        item.tabIndex = item === tab ? 0 : -1;
      }
      container.dataset.selected = String(tabs.indexOf(tab));
      activate(tab);
    }
    if (focus) tab.focus();
  }
  for (const tab of tabs) tab.addEventListener('click', () => select(tab, false));
  container.addEventListener('keydown', (event) => {
    const current = tabs.indexOf(event.target);
    const vertical = container.getAttribute('aria-orientation') === 'vertical';
    const previousKey = vertical ? 'ArrowUp' : 'ArrowLeft';
    const nextKey = vertical ? 'ArrowDown' : 'ArrowRight';
    if (current < 0 || !['Home', 'End', previousKey, nextKey].includes(event.key)) return;
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 :
      (current + (event.key === nextKey ? 1 : -1) + tabs.length) % tabs.length;
    event.preventDefault();
    select(tabs[next], true);
  });
}

const previewBody = document.getElementById('preview-body');
const sampleViews = {
  leads: {
    title: 'Leads',
    headers: ['Lead', 'Company', 'Status'],
    rows: [
      ['Anika Shah', 'Northstar Studio', 'New', ''],
      ['Dev Mehta', 'Cobalt Works', 'In progress', 'purple'],
      ['Riya Kapoor', 'Juniper Living', 'In progress', 'purple'],
      ['Karan Sethi', 'Forma Projects', 'On hold', 'peach'],
    ],
  },
  followups: {
    title: 'Follow-ups',
    headers: ['Task', 'Lead', 'Due'],
    rows: [
      ['Discovery call', 'Riya Kapoor', 'Overdue', 'peach'],
      ['Review proposal', 'Karan Sethi', 'Today', ''],
      ['Share a sample', 'Anika Shah', 'Today', ''],
      ['Check in', 'Dev Mehta', 'Tomorrow', 'purple'],
    ],
  },
};

function setPanelActive(panel, isActive) {
  panel.inert = !isActive;
  if (isActive) panel.removeAttribute('aria-hidden');
  else panel.setAttribute('aria-hidden', 'true');
}

for (const [name, view] of Object.entries(sampleViews)) {
  const scene = document.createElement('div');
  scene.className = 'preview-scene motion-panel';
  scene.dataset.view = name;
  scene.innerHTML = `<div class="preview-table-scroller"><table class="preview-table">
    <thead><tr>${view.headers.map((heading) => `<th scope="col">${heading}</th>`).join('')}</tr></thead>
    <tbody>${view.rows.map(([label, company, status, tone]) =>
      `<tr><td>${label}</td><td>${company}</td><td><span class="tiny-tag ${tone}">${status}</span></td></tr>`).join('')}</tbody></table></div>`;
  setPanelActive(scene, false);
  previewBody.append(scene);
}

wireTabs(document.querySelector('.preview-navigation'), (tab) => {
  const selected = tab.dataset.preview;
  document.getElementById('preview-panel').setAttribute('aria-labelledby', tab.id);
  document.getElementById('preview-title').textContent = sampleViews[selected]?.title || 'Pipeline';
  for (const scene of previewBody.children) setPanelActive(scene, scene.dataset.view === selected);
});

function wirePanelTabs(tabList) {
  const panels = [...tabList.querySelectorAll('[aria-controls]')].map((tab) =>
    document.getElementById(tab.getAttribute('aria-controls')));
  wireTabs(tabList, (tab) => {
    const selected = tab.getAttribute('aria-controls');
    for (const panel of panels) setPanelActive(panel, panel.id === selected);
  });
}
wirePanelTabs(document.querySelector('.journey-tabs'));
wirePanelTabs(document.querySelector('.role-tabs'));

function trackPointer(surface, update) {
  let frame;
  let pointer;
  function reset() {
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
    surface.classList.remove('pointer-active');
    update(0.5, 0.5);
  }
  surface.addEventListener('pointermove', (event) => {
    if (prefersReducedMotion.matches || !hasFinePointer.matches || event.pointerType !== 'mouse') return;
    pointer = { x: event.clientX, y: event.clientY };
    if (frame !== undefined) return;
    frame = requestAnimationFrame(() => {
      frame = undefined;
      const bounds = surface.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const x = Math.min(1, Math.max(0, (pointer.x - bounds.left) / bounds.width));
      const y = Math.min(1, Math.max(0, (pointer.y - bounds.top) / bounds.height));
      surface.classList.add('pointer-active');
      update(x, y);
    });
  }, { passive: true });
  surface.addEventListener('pointerleave', reset);
  surface.addEventListener('pointercancel', reset);
  prefersReducedMotion.addEventListener('change', reset);
  hasFinePointer.addEventListener('change', reset);
}

for (const card of document.querySelectorAll('[data-spotlight]')) {
  trackPointer(card, (x, y) => {
    card.style.setProperty('--spot-x', `${Math.round(x * 100)}%`);
    card.style.setProperty('--spot-y', `${Math.round(y * 100)}%`);
  });
}

const heroPreview = document.querySelector('[data-tilt]');
trackPointer(heroPreview, (x, y) => {
  heroPreview.style.setProperty('--tilt-x', `${((0.5 - y) * 4).toFixed(2)}deg`);
  heroPreview.style.setProperty('--tilt-y', `${((x - 0.5) * 5).toFixed(2)}deg`);
  heroPreview.style.setProperty('--tilt-shine', `${Math.round(x * 100)}%`);
});

if ('IntersectionObserver' in window && typeof Element.prototype.animate === 'function') {
  const reveal = new IntersectionObserver((entries, observer) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const target = entry.target;
      observer.unobserve(target);
      if (prefersReducedMotion.matches) continue;
      target.closest('.journey-section')?.classList.add('aura-visible');
      const siblings = [...(target.closest('[data-stagger]')?.children ?? [])]
        .filter((item) => item.hasAttribute('data-reveal'));
      const order = Math.max(0, siblings.indexOf(target));
      const distance = target.dataset.reveal === 'fade' || target.contains(document.activeElement) ? 0 : 17;
      if (target.hasAttribute('data-chart')) target.classList.add('chart-visible');
      target.animate(
        [{ opacity: 0.52, translate: `0 ${distance}px` }, { opacity: 1, translate: '0 0' }],
        { duration: 555, delay: Math.min(order, 4) * 65, fill: 'backwards', easing: 'cubic-bezier(.22, 1, .36, 1)' },
      );
    }
  }, { threshold: 0.16 });
  for (const section of document.querySelectorAll('[data-reveal]')) reveal.observe(section);
}

if (typeof Element.prototype.animate === 'function') {
  for (const details of document.querySelectorAll('.faqs details')) {
    const summary = details.querySelector('summary');
    let animation;
    let targetOpen = details.open;

    function finish() {
      details.open = targetOpen;
      details.classList.remove('faq-animating');
      animation = undefined;
    }

    summary.addEventListener('click', (event) => {
      if (prefersReducedMotion.matches) return;
      event.preventDefault();
      const start = details.getBoundingClientRect().height;
      targetOpen = !(animation ? targetOpen : details.open);
      animation?.cancel();
      details.open = targetOpen;
      const end = details.getBoundingClientRect().height;
      // The closing panel must stay visible while its height collapses.
      details.open = true;
      if (Math.abs(start - end) < 1) {
        finish();
        return;
      }
      details.classList.add('faq-animating');
      animation = details.animate(
        [{ height: `${start}px` }, { height: `${end}px` }],
        { duration: 335, easing: 'cubic-bezier(.25,.7,.25,1)' },
      );
      animation.onfinish = finish;
    });
    prefersReducedMotion.addEventListener('change', () => {
      if (!prefersReducedMotion.matches || !animation) return;
      animation.cancel();
      finish();
    });
  }
}

const menu = document.querySelector('.menu-toggle');
const nav = document.getElementById('site-nav');

function setMenu(open, restoreFocus = false) {
  nav.classList.toggle('is-open', open);
  menu.setAttribute('aria-expanded', String(open));
  menu.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  if (restoreFocus) menu.focus();
}
menu.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') === 'false'));
nav.addEventListener('click', (event) => {
  if (event.target.closest('a')) setMenu(false);
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && nav.classList.contains('is-open')) setMenu(false, true);
});
window.matchMedia('(min-width: 761px)').addEventListener('change', () => setMenu(false));

const form = document.getElementById('demo-form');
const message = document.getElementById('form-message');
const send = form.querySelector('button[type="submit"]');
let requestId;
let previousPayload;

function status(text, error = false) {
  message.textContent = text;
  message.classList.toggle('error', error);
  message.hidden = false;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (send.disabled) return;
  const payload = Object.fromEntries(new FormData(form));
  const serialized = JSON.stringify(payload);
  if (!requestId || previousPayload !== serialized) {
    requestId = crypto.randomUUID();
    previousPayload = serialized;
  }

  send.disabled = true;
  send.textContent = 'Sending…';
  message.hidden = true;
  try {
    const response = await fetch(form.action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ ...payload, requestId }),
    });
    const result = await response.json();
    if (!response.ok) {
      status(result.error || 'Your request could not be sent. Please try again.', true);
      return;
    }
    form.reset();
    requestId = undefined;
    previousPayload = undefined;
    status('Thanks. Your demo request was received.');
  } catch {
    status('Your request could not be confirmed. Try again or email info@digikore.com.', true);
  } finally {
    send.textContent = 'Send demo request';
    send.disabled = false;
  }
});

document.getElementById('year').textContent = new Date().getFullYear();
