(function () {
  'use strict';

  const toggle = document.querySelector('[data-site-nav-toggle]');
  const mobile = document.querySelector('[data-site-nav-mobile]');
  if (toggle && mobile) {
    const closeMobile = (restoreFocus = false) => {
      toggle.setAttribute('aria-expanded', 'false');
      toggle.textContent = 'Menu';
      mobile.hidden = true;
      if (restoreFocus) toggle.focus();
    };
    toggle.addEventListener('click', () => {
      const open = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', String(!open));
      mobile.hidden = open;
      toggle.textContent = open ? 'Menu' : 'Close';
    });
    mobile.querySelectorAll('a, button').forEach((control) => control.addEventListener('click', () => {
      closeMobile();
    }));
    const nav = toggle.closest('nav');
    document.addEventListener('click', event => {
      if (!mobile.hidden && !nav.contains(event.target)) closeMobile();
    });
    nav.addEventListener('focusout', event => {
      if (!mobile.hidden && event.relatedTarget && !nav.contains(event.relatedTarget)) closeMobile();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') closeMobile(true);
    });
    window.matchMedia('(min-width: 981px)').addEventListener('change', (event) => {
      if (event.matches) closeMobile();
    });
  }
})();
