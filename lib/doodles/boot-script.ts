/**
 * Parser-blocking head script, mirroring preview.ts and resolver.ts without a JS bundle.
 * The registry payload is React-escaped HTML attribute data, never executable source.
 * Keep the literal stable and update its CSP hash in lib/csp.ts when editing it.
 */
export const DOODLE_BOOT_SCRIPT = `(function(){
  try {
    var root = document.documentElement;
    var data = JSON.parse(document.currentScript.getAttribute("data-doodles"));
    var doodles = data.doodles;
    function known(id) {
      return id === "off" || doodles.some(function(d){ return d.id === id; });
    }
    function read() {
      try { return (sessionStorage.getItem(data.storageKey) || "").trim(); } catch(e) { return ""; }
    }
    function write(value) {
      try {
        if (value) sessionStorage.setItem(data.storageKey, value);
        else sessionStorage.removeItem(data.storageKey);
      } catch(e) {}
    }
    var raw = new URLSearchParams(location.search).get("doodle");
    var preview = null;
    if (raw !== null && raw.trim() === "") {
      write(null);
    } else if (raw !== null && known(raw.trim())) {
      preview = raw.trim();
      write(preview);
    } else {
      var stored = read();
      if (stored && known(stored)) preview = stored;
      else if (stored) write(null);
    }
    var now = Date.now();
    var active = preview === "off" ? null : doodles.find(function(d){
      return preview ? d.id === preview : Number.isFinite(d.start) && Number.isFinite(d.end) && d.start <= now && now < d.end;
    });
    if (active) {
      Object.keys(active.styles).forEach(function(key){
        root.style.setProperty(key, active.styles[key]);
      });
      if (active.decorations) root.setAttribute("data-doodle-decoration", active.id);
      var svg = document.getElementById(data.faviconSvgId);
      var png = document.getElementById(data.faviconPngId);
      if (svg) svg.setAttribute("href", active.favicons.svg);
      if (png) png.setAttribute("href", active.favicons.png);
      var meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute("content", active.themeColor);
    }
    root.setAttribute("data-doodle-boot", active ? active.id : "off");
  } catch(e) {
    // The provider resolves normally if initialization is unavailable.
  }
})();`;
