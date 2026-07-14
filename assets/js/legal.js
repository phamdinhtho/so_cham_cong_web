(function(){
  var html = document.documentElement;

  // Theme toggle
  var themeBtn = document.getElementById('themeToggle');
  function applyTheme(t){
    if(t){ html.setAttribute('data-theme', t); } else { html.removeAttribute('data-theme'); }
    themeBtn.textContent = (t === 'dark') ? '☀️' : '🌙';
  }
  var savedTheme = localStorage.getItem('scc-theme');
  if(savedTheme){ applyTheme(savedTheme); } else {
    themeBtn.textContent = window.matchMedia('(prefers-color-scheme: dark)').matches ? '☀️' : '🌙';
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

  // Mobile TOC
  var menuToggle = document.getElementById('menuToggle');
  var tocNav = document.getElementById('tocNav');
  var scrim = document.getElementById('tocScrim');
  function closeToc(){ tocNav.classList.remove('open'); scrim.classList.remove('show'); }
  menuToggle.addEventListener('click', function(){ tocNav.classList.add('open'); scrim.classList.add('show'); });
  scrim.addEventListener('click', closeToc);
  tocNav.querySelectorAll('a').forEach(function(a){ a.addEventListener('click', closeToc); });

  // Active TOC highlighting
  var sections = document.querySelectorAll('section.sec');
  var links = document.querySelectorAll('nav.toc a');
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

  // Back to top
  var backBtn = document.getElementById('backToTop');
  window.addEventListener('scroll', function(){
    backBtn.classList.toggle('show', window.scrollY > 500);
  });
  backBtn.addEventListener('click', function(){ window.scrollTo({top:0, behavior:'smooth'}); });
})();
