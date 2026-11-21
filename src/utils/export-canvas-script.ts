import { VIEWPORT_UNITS_SOURCE } from "@/utils/viewport-units";

/**
 * A frame sized from what its page reports can feed itself: a page that follows
 * its frame's height reports more each time it is given more. Counting growth is
 * not enough to tell, since images landing one by one grow a page the same way,
 * so after a run of growth the frame is held still. A page that keeps growing
 * meanwhile does it on its own and goes on. One that only grows when it is given
 * height, a few times over, is put back to one screen and left there.
 *
 * Embedded in the exported file by its source text, so it may use nothing from
 * outside itself. Returns the function that takes each reported height.
 */
export const createHeightGuard = (
  apply: (height: number) => void,
  screen: number,
) => {
  const REACTION_MS = 500;
  const GROWTH_LIMIT = 6;
  const STRIKES = 3;
  const MAX_HEIGHT = 100000;
  let applied = 0;
  let appliedAt = 0;
  let growths = 0;
  let strikes = 0;
  let heldAt = 0;
  let latest = 0;
  let holding = false;
  let frozen = false;

  const set = (height: number) => {
    applied = height;
    appliedAt = Date.now();
    apply(height);
  };

  const freeze = () => {
    frozen = true;
    console.warn(
      "A page keeps growing with its frame, so its height was frozen.",
    );
    set(screen);
  };

  const settle = () => {
    holding = false;
    if (frozen) return;
    if (latest > heldAt) {
      growths = 0;
      strikes = 0;
      set(latest);
      return;
    }
    strikes += 1;
    if (strikes >= STRIKES) {
      freeze();
      return;
    }
    growths = GROWTH_LIMIT - 1;
    set(latest);
  };

  return (height: number) => {
    if (frozen || !(height > 0)) return;
    if (height > MAX_HEIGHT) {
      freeze();
      return;
    }
    if (holding) {
      latest = height;
      return;
    }
    if (height === applied) return;
    if (height < applied) {
      growths = 0;
      set(height);
      return;
    }
    const reaction = Date.now() - appliedAt < REACTION_MS;
    growths = reaction ? growths + 1 : 1;
    if (!reaction) strikes = 0;
    if (growths < GROWTH_LIMIT) {
      set(height);
      return;
    }
    holding = true;
    heldAt = height;
    latest = height;
    setTimeout(settle, REACTION_MS);
  };
};

/**
 * A notch of a mouse is one full step, however large the browser reports it,
 * and a trackpad's smaller delta its share of one, as on the canvas. Embedded
 * by its source text, so it may use nothing from outside itself.
 */
export const wheelFactor = (pixels: number) => {
  const notches = Math.max(-1, Math.min(1, pixels / 48));
  return Math.pow(1.1, -notches);
};

/**
 * A link in a variant opens nothing, not even in a new tab from a middle click;
 * only an anchor scrolls its own page. A `javascript:` link is left to the
 * variant's own script. Embedded in every frame by its source text.
 */
export const LINK_GUARD =
  "(function(){function g(e){if(e.defaultPrevented||!e.target||!e.target.closest)return;" +
  'var a=e.target.closest("a[href]");if(!a||a.protocol==="javascript:")return;e.preventDefault();' +
  'var h=a.getAttribute("href")||"";if(e.type!=="click"||h.charAt(0)!=="#")return;var i=h.slice(1),t=null;' +
  "try{i=decodeURIComponent(i)}catch(x){console.error(x)}" +
  'if(i&&i!=="top")t=document.getElementById(i)||document.getElementsByName(i)[0];' +
  'if(t)t.scrollIntoView();else if(!i||i==="top")scrollTo(0,0);}' +
  'addEventListener("click",g);addEventListener("auxclick",g);})();';

export const SCRIPT = `
(function () {
  var data = JSON.parse(document.getElementById("fc-tiles").textContent);
  var tiles = data.tiles;
  var stage = document.getElementById("canvas-stage");
  var wrap = document.getElementById("canvas-wrap");
  var zoomDisplay = document.getElementById("zoom-display");
  var PAD = 80;
  var GAP = 100;
  /** One screen at the default reference height, for a tile without its own. */
  var SCREEN = 900;
  var wheelFactor = ${wheelFactor.toString()};
  var createHeightGuard = ${createHeightGuard.toString()};
  var viewportUnits = ${JSON.stringify(VIEWPORT_UNITS_SOURCE)};
  var linkGuard = ${JSON.stringify(LINK_GUARD)};

  /** Measured once: a cropped card with a bar of its own widens by the bar. */
  var probe = document.createElement("div");
  probe.style.cssText = "position:absolute;top:-9999px;width:100px;height:100px;overflow-y:scroll";
  document.body.appendChild(probe);
  var scrollbar = probe.offsetWidth - probe.clientWidth;
  probe.remove();

  /**
   * The frames are sandboxed, so every page reports its own height, the same
   * way it does on the canvas, and the tiles are laid out again around it.
   */
  function reporter(screen) {
    return '<script>try{' + viewportUnits + '(' + screen + ')}catch(e){console.error(e)}' + linkGuard + '(function(){document.documentElement.style.setProperty("height",' + screen + '+"px","important");' +
    'function h(){var b=document.body,' +
    'v=0;if(b){v=Math.max(v,b.getBoundingClientRect().top+' +
    '(window.pageYOffset||0)+b.scrollHeight+(parseFloat(getComputedStyle(b).marginBottom)||0));' +
    'for(var l=b.lastElementChild;l;l=l.previousElementSibling){var q=l.getBoundingClientRect(),s=getComputedStyle(l);' +
    'if(q.height&&s.position!=="fixed"&&s.position!=="absolute"){v=Math.max(v,q.bottom+(window.pageYOffset||0)+(parseFloat(s.marginBottom)||0));break;}}}' +
    'return Math.ceil(v)}function r(){try{parent.postMessage({__fc:1,h:h()},"*")}catch(e){console.error(e)}}' +
    'if(typeof ResizeObserver!=="undefined"){var o=new ResizeObserver(r);' +
    'o.observe(document.documentElement);if(document.body)o.observe(document.body);' +
    'if(document.body)for(var c=document.body.firstElementChild;c;c=c.nextElementSibling)o.observe(c);}' +
    'addEventListener("load",r);setTimeout(r,80);r();})()<' + '/script>';
  }

  /** As on the canvas: only a fixed height crops, and the bar shows only when the page is taller. */
  function applyCrop(entry) {
    var crop = entry.tile.crop;
    if (!(crop > 0)) return;
    var scroll = data.cropScroll && entry.content > crop;
    entry.crop.dataset.crop = "";
    entry.crop.style.blockSize = crop + "px";
    entry.crop.style.inlineSize = (entry.tile.w + (scroll ? scrollbar : 0)) + "px";
    if (scroll) {
      delete entry.crop.dataset.noScroll;
    } else {
      entry.crop.dataset.noScroll = "";
      entry.crop.scrollTop = 0;
    }
  }

  var entries = tiles.map(function (tile) {
    var node = document.createElement("div");
    node.className = "variant";

    var label = document.createElement("div");
    label.className = "variant-label";
    var num = document.createElement("span");
    num.className = "variant-num";
    num.textContent = tile.n;
    var name = document.createElement("span");
    name.textContent = tile.name;
    label.appendChild(num);
    label.appendChild(name);

    var frame = document.createElement("iframe");
    frame.setAttribute("sandbox", "allow-scripts");
    frame.setAttribute("scrolling", "no");
    frame.setAttribute("title", tile.name);
    frame.style.width = tile.w + "px";
    frame.style.height = tile.h + "px";
    frame.addEventListener("load", function () { frame.dataset.ready = "true"; });

    var crop = document.createElement("div");
    crop.className = "variant-crop";
    crop.appendChild(frame);

    node.appendChild(label);
    node.appendChild(crop);
    stage.appendChild(node);
    var entry = {
      tile: tile, node: node, crop: crop, frame: frame,
      html: tile.html, mounted: false, content: tile.h,
      screen: tile.screen > 0 ? tile.screen : SCREEN
    };
    applyCrop(entry);
    entry.report = createHeightGuard(function (height) {
      entry.content = height;
      frame.style.height = height + "px";
      applyCrop(entry);
      scheduleLayout();
    }, entry.screen);
    return entry;
  });

  /**
   * The canvas's own pass: every box is measured before a tile moves. Free
   * placement keeps the places it was given; rows are packed by the tiles'
   * real sizes, so a page that reports a new height moves its neighbours.
   */
  function layout() {
    var boxes = entries.map(function (entry) {
      return { w: entry.node.offsetWidth, h: entry.node.offsetHeight };
    });
    var perRow = Math.max(1, Math.min(data.perRow, entries.length));
    var right = 0, bottom = 0, x = 0, y = 0, rowHeight = 0;
    entries.forEach(function (entry, i) {
      var at;
      if (data.free) {
        at = { x: entry.tile.x, y: entry.tile.y };
      } else {
        if (i > 0 && i % perRow === 0) {
          y += rowHeight + GAP;
          x = 0;
          rowHeight = 0;
        }
        at = { x: x, y: y };
        x += boxes[i].w + GAP;
        rowHeight = Math.max(rowHeight, boxes[i].h);
      }
      entry.node.style.left = (PAD + at.x) + "px";
      entry.node.style.top = (PAD + at.y) + "px";
      right = Math.max(right, at.x + boxes[i].w);
      bottom = Math.max(bottom, at.y + boxes[i].h);
    });
    stage.style.inlineSize = (right + PAD * 2) + "px";
    stage.style.blockSize = (bottom + PAD * 2) + "px";
  }

  var layoutPending = false;
  function scheduleLayout() {
    if (layoutPending) return;
    layoutPending = true;
    requestAnimationFrame(function () {
      layoutPending = false;
      layout();
    });
  }

  layout();

  window.addEventListener("message", function (event) {
    var message = event.data;
    if (!message || message.__fc !== 1 || typeof message.h !== "number" || !(message.h > 0)) return;
    for (var i = 0; i < entries.length; i++) {
      var entry = entries[i];
      if (entry.frame.contentWindow !== event.source) continue;
      entry.report(message.h);
      return;
    }
  });

  /** Mounting every frame at once locks the page up on a large project. */
  function mount(entry) {
    if (entry.mounted) return;
    entry.mounted = true;
    entry.frame.srcdoc = entry.html + reporter(entry.screen);
  }

  if (typeof IntersectionObserver === "undefined") {
    entries.forEach(mount);
  } else {
    var watcher = new IntersectionObserver(function (seen) {
      seen.forEach(function (item) {
        if (!item.isIntersecting) return;
        watcher.unobserve(item.target);
        for (var i = 0; i < entries.length; i++) {
          if (entries[i].node === item.target) { mount(entries[i]); return; }
        }
      });
    }, { root: wrap, rootMargin: "400px" });
    entries.forEach(function (entry) { watcher.observe(entry.node); });
  }

  var scale = 0.25, tx = 80, ty = 80;

  function apply() {
    stage.style.transform = "translate(" + tx + "px, " + ty + "px) scale(" + scale + ")";
    zoomDisplay.textContent = Math.round(scale * 100) + "%";
  }

  function setScale(next, ox, oy) {
    var clamped = Math.max(0.05, Math.min(4, next));
    var ratio = clamped / scale;
    tx = ox - (ox - tx) * ratio;
    ty = oy - (oy - ty) * ratio;
    scale = clamped;
    apply();
  }

  /**
   * The wrap must never sit scrolled, or every sum here measures from the
   * wrong corner. Its overflow: clip rules that out; where clip is not
   * supported, a scroll that still lands is handed to the pan instead.
   */
  function absorbScroll() {
    var left = wrap.scrollLeft, top = wrap.scrollTop;
    if (!left && !top) return;
    wrap.scrollLeft = 0;
    wrap.scrollTop = 0;
    tx -= left;
    ty -= top;
    apply();
  }
  wrap.addEventListener("scroll", absorbScroll);

  function fromCentre(factor) {
    var box = wrap.getBoundingClientRect();
    setScale(scale * factor, box.width / 2, box.height / 2);
  }

  document.getElementById("zoom-in").addEventListener("click", function () { fromCentre(1.25); });
  document.getElementById("zoom-out").addEventListener("click", function () { fromCentre(1 / 1.25); });

  var themeButton = document.getElementById("theme");
  var themeColor = document.querySelector('meta[name="theme-color"]');
  /** Under the system choice the file follows the system until the toggle is used. */
  var followSystem = data.theme === "system";
  function renderTheme() {
    var root = document.documentElement;
    var light = root.dataset.theme === "light";
    themeButton.title = light ? "Switch to dark theme" : "Switch to light theme";
    themeColor.content = getComputedStyle(root).getPropertyValue("--bg-elev").trim();
  }
  function setTheme(light) {
    var root = document.documentElement;
    /** Transitions are muted for the two frames the new values take to paint. */
    root.classList.add("theme-switching");
    if (light) root.dataset.theme = "light";
    else delete root.dataset.theme;
    renderTheme();
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        root.classList.remove("theme-switching");
      });
    });
  }
  themeButton.addEventListener("click", function () {
    followSystem = false;
    setTheme(document.documentElement.dataset.theme !== "light");
  });
  if (followSystem && window.matchMedia) {
    var system = window.matchMedia("(prefers-color-scheme: light)");
    if (typeof system.addEventListener === "function") {
      system.addEventListener("change", function (event) {
        if (followSystem) setTheme(event.matches);
      });
    }
  }
  renderTheme();

  /** A notch is pixels in one browser, lines or pages in the next. */
  function wheelPixels(event) {
    if (event.deltaMode === 1) return event.deltaY * 16;
    if (event.deltaMode === 2) return event.deltaY * wrap.clientHeight;
    return event.deltaY;
  }

  wrap.addEventListener("wheel", function (event) {
    /** With Ctrl or Cmd held the browser zooms the whole page itself. */
    if (event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    absorbScroll();
    /** Over a cropped variant with a bar the wheel scrolls it, as on the canvas. */
    var crop = event.target && event.target.closest
      ? event.target.closest(".variant-crop[data-crop]:not([data-no-scroll])")
      : null;
    if (crop && crop.scrollHeight > crop.clientHeight) {
      crop.scrollTop += wheelPixels(event) / scale;
      return;
    }
    /** A sideways swipe is not a zoom, not even with a little drift in it. */
    if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
    var box = wrap.getBoundingClientRect();
    setScale(
      scale * wheelFactor(wheelPixels(event)),
      event.clientX - box.left,
      event.clientY - box.top
    );
  }, { passive: false });

  var panning = false, startX = 0, startY = 0, baseX = 0, baseY = 0;

  /** A press on the bar of a cropped variant is a scroll, not a pan. */
  function onScrollbar(event) {
    var el = event.target;
    if (!el || !el.classList || !el.classList.contains("variant-crop")) return false;
    return event.offsetX > el.clientWidth;
  }

  wrap.addEventListener("pointerdown", function (event) {
    if (onScrollbar(event)) return;
    panning = true;
    wrap.classList.add("dragging");
    startX = event.clientX; startY = event.clientY; baseX = tx; baseY = ty;
    try { wrap.setPointerCapture(event.pointerId); } catch (e) { /* ignored */ }
  });
  wrap.addEventListener("pointermove", function (event) {
    if (!panning) return;
    tx = baseX + (event.clientX - startX);
    ty = baseY + (event.clientY - startY);
    apply();
  });
  function stopPan() { panning = false; wrap.classList.remove("dragging"); }
  wrap.addEventListener("pointerup", stopPan);
  wrap.addEventListener("pointercancel", stopPan);

  apply();
})();
`;
