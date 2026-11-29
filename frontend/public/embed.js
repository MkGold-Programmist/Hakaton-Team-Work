/*! CYBERGUARD TJ widget — one line on any site:
 *  <script src="https://YOUR-SITE/embed.js" async></script>
 *  data-mode="inline" (default: a 4:3 card where the script stands) | "button" (a floating shield button)
 *  data-lang="ru|tg|en"  data-theme="auto|light|dark"  data-width="420px"  data-target="#css-selector"
 */
(function () {
  var s = document.currentScript;
  if (!s) return;
  var d = s.dataset || {};
  var origin = new URL(s.src, location.href).origin;
  var q = "?embed=1&lang=" + encodeURIComponent(d.lang || "ru") + (d.theme && d.theme !== "auto" ? "&theme=" + encodeURIComponent(d.theme) : "");
  var title = { ru: "CYBERGUARD TJ — проверка сообщения", tg: "CYBERGUARD TJ — санҷиши паём", en: "CYBERGUARD TJ — message check" }[d.lang] || "CYBERGUARD TJ";

  function frame() {
    var f = document.createElement("iframe");
    f.src = origin + "/widget.html" + q;
    f.title = title;
    f.loading = "lazy";
    f.allow = "clipboard-read; clipboard-write";
    f.style.cssText = "display:block;width:100%;aspect-ratio:4/3;height:auto;border:0;border-radius:18px;" +
      "box-shadow:0 10px 30px rgba(13,41,29,.16);background:#f2f8f4;color-scheme:normal";
    return f;
  }

  if (d.mode !== "button") {
    var box = document.createElement("div");
    box.style.cssText = "max-width:" + (d.width || "460px") + ";width:100%;margin:12px 0";
    box.appendChild(frame());
    var target = d.target && document.querySelector(d.target);
    if (target) target.appendChild(box); else s.parentNode.insertBefore(box, s.nextSibling);
    return;
  }

  // Floating button + 4:3 panel above it.
  var btn = document.createElement("button");
  btn.type = "button";
  btn.setAttribute("aria-label", title);
  btn.setAttribute("aria-expanded", "false");
  btn.innerHTML = '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>';
  btn.style.cssText = "position:fixed;right:18px;bottom:18px;z-index:2147483000;width:60px;height:60px;border-radius:50%;border:0;cursor:pointer;" +
    "background:#0f7a4f;box-shadow:0 8px 24px rgba(15,122,79,.45);display:grid;place-items:center;transition:transform .2s";
  var panel = document.createElement("div");
  panel.style.cssText = "position:fixed;right:18px;bottom:90px;z-index:2147483000;width:min(" + (d.width || "400px") + ",calc(100vw - 24px));" +
    "display:none;opacity:0;transform:translateY(10px);transition:opacity .2s,transform .2s";
  var f = null;
  function toggle(open) {
    if (open && !f) { f = frame(); f.loading = "eager"; panel.appendChild(f); }
    btn.setAttribute("aria-expanded", String(open));
    btn.style.transform = open ? "rotate(-12deg) scale(.94)" : "";
    if (open) { panel.style.display = "block"; requestAnimationFrame(function () { panel.style.opacity = "1"; panel.style.transform = "none"; }); }
    else { panel.style.opacity = "0"; panel.style.transform = "translateY(10px)"; setTimeout(function () { if (btn.getAttribute("aria-expanded") === "false") panel.style.display = "none"; }, 200); }
  }
  btn.addEventListener("click", function () { toggle(btn.getAttribute("aria-expanded") !== "true"); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") toggle(false); });
  function mount() { document.body.appendChild(panel); document.body.appendChild(btn); }
  if (document.body) mount(); else document.addEventListener("DOMContentLoaded", mount);
})();
