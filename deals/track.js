/* 픽딜 유입 채널 추적 (2026-12-31)
   - deals/index.html, deals/life.html 공용 경량 스크립트 (외부 라이브러리 없음)
   - 기존 방문자 카운터와 같은 무료 카운터(abacus.jasoncameron.dev) · 같은 네임스페이스(pickdeal-deals) 사용
   - 실패해도 페이지 본문·링크 이동·기존 #visitBadge 에 전혀 영향을 주지 않도록 전부 try/catch 로 감쌌습니다.
   - 본인 기기 영구 제외 (2027-01-01): ?me=1 로 한 번 열면 이 도메인 localStorage 에 pd_exclude_me=1 저장
     → 같은 도메인의 deals/index.html · deals/life.html 모두에서 방문·클릭 등 어떤 /hit/ 도 보내지 않음.
     ?me=0 으로 열면 해제. (같은 GitHub Pages 도메인이라 한 번만 열어도 두 페이지에 적용됨)
   - abacus 는 GET /hit/{ns}/{key} 로만 증가합니다(POST/sendBeacon 은 문서 페이지로 308 리다이렉트되므로 사용하지 않음).
   - 개인정보(IP 포함 어떤 식별자도) 를 저장하거나 전송하지 않습니다. 채널 분류값만 숫자 카운터를 올립니다.

   키 규칙 (ns = pickdeal-deals)
     deals/  : pd_src_day_{YYYYMMDD}_{ch},  pd_src_total_{ch},  pd_click_total_{ch}
               (전체 방문은 기존 스크립트의 today-{YYYY-MM-DD} / total-visits 사용)
     life.html: pdl_src_day_{YYYYMMDD}_{ch}, pdl_src_total_{ch}, pdl_click_total_{ch}
               + pdl_today-{YYYY-MM-DD}, pdl_total-visits (페이지 전체 방문)
     ch = ig | th | yt | fb | blog | search | kakao | direct | etc
          + 세부 채널(2026-12-31 추가, 플랫폼 합계에는 stats.html 에서 합산)
            yt_pogeun | yt_chunsam | fb_pogeun | fb_chunsam |
            ig_pogeun | ig_chunsam | ig_pickdeal | th_pickdeal
          * 세부 코드는 자기 카운터 1개만 올립니다(상위 플랫폼 카운터는 따로 올리지 않음 → 중복 없음).
          * stats.html 이 플랫폼 합계 = 기본 코드 + 세부 코드 로 계산합니다.
*/
(function () {
  "use strict";
  var API = "https://abacus.jasoncameron.dev";
  var NS = "pickdeal-deals";
  var CH = ["ig", "th", "yt", "fb", "blog", "search", "kakao", "direct", "etc",
            "yt_pogeun", "yt_chunsam", "fb_pogeun", "fb_chunsam",
            "ig_pogeun", "ig_chunsam", "ig_pickdeal", "th_pickdeal"];
  /* 세부 코드 -> 상위 플랫폼 (여기 없는 값은 기존 플랫폼 매핑으로 넘어감) */
  var SUB = {
    yt_pogeun: "yt", yt_chunsam: "yt",
    fb_pogeun: "fb", fb_chunsam: "fb",
    ig_pogeun: "ig", ig_chunsam: "ig", ig_pickdeal: "ig",
    th_pickdeal: "th"
  };

  try {
    /* ---------- 본인 기기 영구 제외 (?me=1 설정 / ?me=0 해제) ---------- */
    var EXCLUDE_KEY = "pd_exclude_me";
    try {
      var meM = /[?&]me=([^&#]*)/i.exec(String(location.search || ""));
      if (meM) {
        var mv = String(meM[1] || "").trim().toLowerCase();
        if (mv === "1" || mv === "true" || mv === "on" || mv === "yes") {
          window.localStorage.setItem(EXCLUDE_KEY, "1");
        } else if (mv === "0" || mv === "false" || mv === "off" || mv === "no") {
          window.localStorage.removeItem(EXCLUDE_KEY);
        }
      }
    } catch (e) {}
    var excludedMe = false;
    try { excludedMe = window.localStorage.getItem(EXCLUDE_KEY) === "1"; } catch (e) {}
    /* 제외 중이면 어떤 카운터(/hit/)도 보내지 않는다 — 클릭 리스너도 붙이지 않음 */
    if (excludedMe) return;

    if (!window.fetch) return;

    var path = String(location.pathname || "");
    var isLife = /\/life\.html?$/i.test(path);
    var P = isLife ? "pdl_" : "pd_";

    function pad2(n) { return (n < 10 ? "0" : "") + n; }

    /* 한국 시간(Asia/Seoul) 기준 YYYY-MM-DD */
    function kstDay() {
      try {
        return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
      } catch (e) {
        var d = new Date(Date.now() + 9 * 3600 * 1000);
        return d.getUTCFullYear() + "-" + pad2(d.getUTCMonth() + 1) + "-" + pad2(d.getUTCDate());
      }
    }

    function sGet(k) { try { return window.sessionStorage.getItem(k); } catch (e) { return null; } }
    function sSet(k) { try { window.sessionStorage.setItem(k, "1"); } catch (e) {} }

    /* 카운터 1 증가 (비동기, 결과 기다리지 않음, 실패 무시) */
    function hit(key) {
      try {
        var url = API + "/hit/" + NS + "/" + encodeURIComponent(key);
        var p = window.fetch(url, { mode: "cors", cache: "no-store", keepalive: true });
        if (p && p.catch) p.catch(function () {});
      } catch (e) {}
    }

    /* ---------- 유입 채널 판별 ---------- */
    function getParam() {
      var m = /[?&](?:src|utm_source)=([^&#]*)/i.exec(String(location.search || ""));
      if (!m) return "";
      var v = m[1].replace(/\+/g, " ");
      try { v = decodeURIComponent(v); } catch (e) {}
      return String(v).trim().toLowerCase();
    }

    /* 세부 채널 코드 판별 (yt_pogeun, youtube-pogeun, ig_chunsam, insta_pickdeal 등 허용) */
    function subCode(t) {
      if (Object.prototype.hasOwnProperty.call(SUB, t)) return t;
      var m = /^(yt|youtube|youtu|fb|facebook|meta|ig|insta|instagram|th|thread|threads)_(pogeun|pogeunnyang|chunsam|chunsam_alley|pickdeal)$/.exec(t);
      if (!m) return "";
      var p = m[1], base = (p === "fb" || p === "facebook" || p === "meta") ? "fb" : (p === "ig" || p === "insta" || p === "instagram") ? "ig" : (p === "th" || p === "thread" || p === "threads") ? "th" : "yt";
      var w = m[2], who = w.indexOf("pogeun") === 0 ? "pogeun" : w.indexOf("chunsam") === 0 ? "chunsam" : "pickdeal";
      var code = base + "_" + who;
      return Object.prototype.hasOwnProperty.call(SUB, code) ? code : "";
    }

    /* ?src= / ?utm_source= 값 매핑 */
    function mapToken(v) {
      var t = String(v || "").toLowerCase().replace(/[\s\-.]+/g, "_");
      if (!t) return "";
      var sc = subCode(t);
      if (sc) return sc;
      if (/^(ig|insta)/.test(t)) return "ig";
      if (/^(th|thread)/.test(t)) return "th";
      if (/^(yt|youtu)/.test(t)) return "yt";
      if (/^(fb|facebook|meta)/.test(t)) return "fb";
      if (/^(blog|blogspot|tistory|brunch)/.test(t)) return "blog";
      if (/^(search|google|naver|daum|bing)/.test(t)) return "search";
      if (/^(kakao|kakaotalk|katalk|story)/.test(t)) return "kakao";
      if (/^(direct|none|web)/.test(t)) return "direct";
      return "etc";
    }

    /* document.referrer 호스트 자동 분류 */
    function mapHost(h) {
      h = String(h || "").toLowerCase();
      if (!h) return "direct";
      try { if (h === String(location.hostname || "").toLowerCase()) return "direct"; } catch (e) {}
      if (h.indexOf("instagram.") >= 0) return "ig";
      if (h.indexOf("threads.net") >= 0 || h.indexOf("threads.com") >= 0) return "th";
      if (h.indexOf("youtube.") >= 0 || h.indexOf("youtu.be") >= 0) return "yt";
      if (h.indexOf("facebook.") >= 0 || h.indexOf("fb.com") >= 0 || h.indexOf("fb.me") >= 0) return "fb";
      if (h.indexOf("blogspot.") >= 0 || h.indexOf("blog.naver.") >= 0 || h.indexOf("tistory.com") >= 0) return "blog";
      if (h.indexOf("google.") >= 0 || h.indexOf("naver.") >= 0 || h.indexOf("bing.") >= 0 || h.indexOf("daum.") >= 0) return "search";
      if (h.indexOf("kakao.") >= 0 || h.indexOf("kakaotalk.") >= 0) return "kakao";
      return "etc";
    }

    function detect() {
      var p = getParam();
      if (p) {
        var c = mapToken(p);
        return c || "etc";
      }
      var r = "";
      try { r = String(document.referrer || ""); } catch (e) {}
      if (!r) return "direct";
      var m = /^https?:\/\/([^\/?#:]+)/i.exec(r);
      if (!m) return "direct";
      return mapHost(m[1]);
    }

    var ch = detect();
    if (CH.indexOf(ch) < 0) ch = "etc";

    var dayDash = kstDay();                 /* 2026-12-31 */
    var day = dayDash.replace(/-/g, "");    /* 20261231 */

    /* 1) 채널별 오늘 + 누적 — 같은 세션(새로고침 포함)에서는 각각 1회만 증가 */
    try {
      var kDay = P + "src_day_" + day + "_" + ch;
      if (!sGet(kDay)) { sSet(kDay); hit(kDay); }
      var kTot = P + "src_total_" + ch;
      if (!sGet(kTot)) { sSet(kTot); hit(kTot); }
    } catch (e) {}

    /* 2) life.html 전체 방문 카운터 (deals/index.html 은 기존 #visitBadge 스크립트가 이미 집계 → 여기서는 건드리지 않음) */
    try {
      if (isLife) {
        var lfDay = "pdl_visit_day_" + dayDash;
        if (!sGet(lfDay)) { sSet(lfDay); hit("pdl_today-" + dayDash); }
        var lfTot = "pdl_visit_total";
        if (!sGet(lfTot)) { sSet(lfTot); hit("pdl_total-visits"); }
      }
    } catch (e) {}

    /* 3) 상품 링크 클릭 — 페이지·채널별 세션당 1회만 증가 (실패해도 링크 이동에 영향 없음) */
    function findAnchor(node) {
      while (node && node !== document) {
        try { if (node.tagName && node.tagName.toUpperCase() === "A") return node; } catch (e) {}
        node = node.parentNode;
      }
      return null;
    }
    function isProductLink(a) {
      try {
        if (isLife) return (" " + String(a.className || "") + " ").indexOf(" cta ") >= 0;
        if ((" " + String(a.className || "") + " ").indexOf(" go ") >= 0) return true;
        var n = a.parentNode;
        while (n && n !== document) {
          if (n.id === "sheetLinks") return true;
          n = n.parentNode;
        }
      } catch (e) {}
      return false;
    }
    try {
      document.addEventListener("click", function (e) {
        try {
          var a = findAnchor(e.target);
          if (!a) return;
          if (!isProductLink(a)) return;
          var href = a.getAttribute("href") || "";
          if (!/^https?:\/\//i.test(href)) return;
          var flag = P + "click_sent_" + ch;
          if (sGet(flag)) return;
          sSet(flag);
          hit(P + "click_total_" + ch);
        } catch (err) {}
      }, true);
    } catch (e) {}
  } catch (e) {}
})();
