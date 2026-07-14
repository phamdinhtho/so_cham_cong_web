(function(){
  var html = document.documentElement;

  // Theme toggle
  var ICON_SUN = '<svg class="icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>';
  var ICON_MOON = '<svg class="icon" viewBox="0 0 24 24"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
  var themeBtn = document.getElementById('themeToggle');
  function applyTheme(t){
    if(t){ html.setAttribute('data-theme', t); } else { html.removeAttribute('data-theme'); }
    themeBtn.innerHTML = (t === 'dark') ? ICON_SUN : ICON_MOON;
  }
  var savedTheme = localStorage.getItem('scc-theme');
  if(savedTheme){ applyTheme(savedTheme); } else {
    themeBtn.innerHTML = window.matchMedia('(prefers-color-scheme: dark)').matches ? ICON_SUN : ICON_MOON;
  }
  themeBtn.addEventListener('click', function(){
    var current = html.getAttribute('data-theme') || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    var next = current === 'dark' ? 'light' : 'dark';
    localStorage.setItem('scc-theme', next);
    applyTheme(next);
  });

  // Language toggle
  var langBtn = document.getElementById('langToggle');
  function applyLang(lang){
    html.classList.remove('lang-vi','lang-en');
    html.classList.add('lang-' + lang);
    html.setAttribute('lang', lang);
    langBtn.textContent = lang === 'vi' ? 'EN' : 'VI';
  }
  var savedLang = localStorage.getItem('scc-lang') || 'vi';
  applyLang(savedLang);
  langBtn.addEventListener('click', function(){
    var next = html.classList.contains('lang-vi') ? 'en' : 'vi';
    localStorage.setItem('scc-lang', next);
    applyLang(next);
  });

  // Mobile TOC — only present on long-form pages (privacy/terms/delete-account)
  var menuToggle = document.getElementById('menuToggle');
  var tocNav = document.getElementById('tocNav');
  var scrim = document.getElementById('tocScrim');
  if (menuToggle && tocNav && scrim) {
    function closeToc(){ tocNav.classList.remove('open'); scrim.classList.remove('show'); }
    menuToggle.addEventListener('click', function(){ tocNav.classList.add('open'); scrim.classList.add('show'); });
    scrim.addEventListener('click', closeToc);
    tocNav.querySelectorAll('a').forEach(function(a){ a.addEventListener('click', closeToc); });
  }

  // Active TOC highlighting
  var sections = document.querySelectorAll('section.sec');
  var links = document.querySelectorAll('nav.toc a');
  if (sections.length && links.length) {
    var observer = new IntersectionObserver(function(entries){
      entries.forEach(function(entry){
        if(entry.isIntersecting){
          links.forEach(function(l){ l.classList.remove('active'); });
          var link = document.querySelector('nav.toc a[href="#' + entry.target.id + '"]');
          if(link){ link.classList.add('active'); }
        }
      });
    }, { rootMargin: '-20% 0px -70% 0px' });
    sections.forEach(function(s){ observer.observe(s); });
  }

  // Back to top
  var backBtn = document.getElementById('backToTop');
  if (backBtn) {
    window.addEventListener('scroll', function(){
      backBtn.classList.toggle('show', window.scrollY > 500);
    });
    backBtn.addEventListener('click', function(){ window.scrollTo({top:0, behavior:'smooth'}); });
  }
})();
