/* Bana İngilizce Lazım · çerez onayı ve Google Analytics (v1)
   Kullanım: <script src="cerez.js" data-ga="G-XXXXXXX" data-spa="1" defer></script>
   - Analytics yalnızca ziyaretçi "Kabul et" derse yüklenir. Reddederse hiçbir Google kodu çalışmaz.
   - Seçim bu tarayıcıda saklanır. Değiştirmek için: BILCerez.ac()  (ör. "Çerez tercihleri" bağlantısı)
   - Adres çubuğundaki sorgu parametreleri (kod, kullanıcı vb.) Analytics'e gönderilmez.
   - data-spa="1": tek sayfalık uygulamada (.panel.active değişince) sayfa görüntüleme sayılır. */
(function () {
  var me = document.currentScript;
  var GA = me && me.getAttribute('data-ga');
  var SPA = me && me.getAttribute('data-spa') === '1';
  var KEY = 'bil_cerez_v1';
  var loaded = false;

  function get() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function set(v) { try { localStorage.setItem(KEY, v); } catch (e) {} }

  function cleanLocation(extra) {
    return location.origin + location.pathname + (extra ? '#' + extra : '');
  }

  function load() {
    if (loaded || !GA) return;
    loaded = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { dataLayer.push(arguments); };
    gtag('js', new Date());
    gtag('config', GA, {
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false
    });
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(GA);
    document.head.appendChild(s);
    pageView();
    if (SPA) watchPanels();
  }

  var lastPanel = null;
  function pageView(panelId, panelTitle) {
    if (!loaded) return;
    gtag('event', 'page_view', {
      page_location: cleanLocation(panelId),
      page_path: location.pathname + (panelId ? '#' + panelId : ''),
      page_title: panelTitle || document.title
    });
  }
  function watchPanels() {
    function check() {
      var p = document.querySelector('.panel.active');
      var id = p && p.id;
      if (!id || id === lastPanel) return;
      lastPanel = id;
      var h = p.querySelector('h1, h2');
      var t = (h && h.textContent.trim()) || id;
      pageView(id, t.slice(0, 80));
    }
    new MutationObserver(function () { clearTimeout(check.t); check.t = setTimeout(check, 300); })
      .observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
    check();
  }

  function bar() {
    if (document.getElementById('bil-cerez')) return;
    var css = '#bil-cerez{position:fixed;left:12px;right:12px;bottom:12px;z-index:2147483000;max-width:760px;margin:0 auto;background:#0f172a;color:#e2e8f0;border-radius:16px;padding:16px 18px;box-shadow:0 18px 40px rgba(0,0,0,.28);font:600 14px/1.5 Nunito,system-ui,-apple-system,"Segoe UI",sans-serif;display:flex;flex-wrap:wrap;align-items:center;gap:12px}' +
      '#bil-cerez p{margin:0;flex:1 1 300px}#bil-cerez b{color:#fff}' +
      '#bil-cerez button{font:800 14px Nunito,system-ui,sans-serif;border-radius:10px;padding:10px 16px;cursor:pointer;border:2px solid #475569;background:transparent;color:#fff}' +
      '#bil-cerez button.ok{background:#0d9488;border-color:#0d9488}' +
      '#bil-cerez button:focus-visible{outline:3px solid #facc15;outline-offset:2px}';
    var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    var d = document.createElement('div');
    d.id = 'bil-cerez'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Çerez tercihi');
    d.innerHTML = '<p><b>Çerezler</b> · Hangi sayfaların ziyaret edildiğini saymak için Google Analytics çerezlerini kullanmak istiyoruz. Adınız veya kullanıcı adınız gönderilmez. Reddederseniz site aynen çalışır.</p>' +
      '<button type="button" class="no">Reddet</button><button type="button" class="ok">Kabul et</button>';
    d.querySelector('.ok').onclick = function () { set('kabul'); d.remove(); load(); };
    d.querySelector('.no').onclick = function () { set('red'); d.remove(); };
    document.body.appendChild(d);
  }

  window.BILCerez = {
    ac: function () {
      var old = get();
      try { localStorage.removeItem(KEY); } catch (e) {}
      // Daha önce kabul edilmişse, reddetmenin tam etkisi için sayfa yenilenir
      if (old === 'kabul') {
        document.cookie.split(';').forEach(function (c) {
          var n = c.split('=')[0].trim();
          if (/^_ga/.test(n)) {
            var h = location.hostname, parts = h.split('.');
            for (var i = 0; i < parts.length - 1; i++) {
              document.cookie = n + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; domain=.' + parts.slice(i).join('.');
            }
            document.cookie = n + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
          }
        });
        location.reload(); return;
      }
      bar();
    }
  };

  function start() {
    var v = get();
    if (v === 'kabul') load();
    else if (v !== 'red') bar();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
