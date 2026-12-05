import { readProjectData } from "@/scripts/canvas/project-data";
import { LINK_GUARD } from "@/utils/export-canvas-script";
import {
  replaceViewportUnits,
  VIEWPORT_UNITS_SOURCE,
} from "@/utils/viewport-units";

const projectView = readProjectData();

/**
 * The single view's frame scrolls its own page and takes the pointer, so the
 * page itself reports its scroll and, while notes are being placed, turns a
 * click into a point instead of letting the variant act on it.
 */
const NOTE_MODE =
  'var nm=null;addEventListener("message",function(e){var m=e.data;if(!m||m.__fc!==11)return;' +
  'if(m.on&&!nm){nm=document.createElement("style");nm.textContent="*{cursor:crosshair!important}";' +
  "(document.head||document.documentElement).appendChild(nm)}else if(!m.on&&nm){nm.remove();nm=null}});" +
  'function nb(e){if(!nm)return;e.preventDefault();e.stopPropagation();if(e.type!=="click")return;' +
  'try{parent.postMessage({__fc:12,x:e.clientX+(window.pageXOffset||0),y:e.clientY+(window.pageYOffset||0)},"*")}catch(x){console.error(x)}}' +
  'addEventListener("pointerdown",nb,true);addEventListener("mousedown",nb,true);addEventListener("click",nb,true);' +
  'addEventListener("scroll",function(){try{parent.postMessage({__fc:13,x:window.pageXOffset||0,y:window.pageYOffset||0},"*")}catch(x){console.error(x)}},{passive:true});' +
  'addEventListener("keydown",function(e){if(!nm||e.key!=="Escape")return;try{parent.postMessage({__fc:14},"*")}catch(x){console.error(x)}});';

/**
 * The page's height as it finishes loading, marked `s`: the heights reported
 * before it, with images still on the way, are the page half drawn.
 */
const SETTLED =
  'addEventListener("load",function(){try{parent.postMessage({__fc:1,h:h(),s:1},"*")}catch(x){console.error(x)}});';

/**
 * A sandboxed frame has no same-origin access, so the document reports its
 * own height instead of being measured from the outside.
 *
 * The root's scrollHeight is left out on purpose: it is never less than the
 * frame it sits in, so a frame could only ever grow and a page shorter than
 * its frame kept an empty tail.
 *
 * A frame that grows to fit its page also gets a root of one screen, because
 * `html{height:100%}` would otherwise follow the frame and the frame the page.
 * The root's box then says nothing about the page, so only the body is read,
 * with the last child's bottom margin, which the root would have held.
 */
const reporter = (rootHeight: number) =>
  "<script>" +
  (rootHeight
    ? "try{" +
      VIEWPORT_UNITS_SOURCE +
      "(" +
      rootHeight +
      ")}catch(e){console.error(e)}"
    : "") +
  "(function(){var f=" +
  rootHeight +
  ';if(f)document.documentElement.style.setProperty("height",f+"px","important");' +
  "function h(){var d=document.documentElement,b=document.body," +
  "v=f?0:d.getBoundingClientRect().height;if(b){v=Math.max(v,b.getBoundingClientRect().top+" +
  "(window.pageYOffset||0)+b.scrollHeight+(parseFloat(getComputedStyle(b).marginBottom)||0));" +
  "if(f)for(var l=b.lastElementChild;l;l=l.previousElementSibling){var q=l.getBoundingClientRect(),s=getComputedStyle(l);" +
  'if(q.height&&s.position!=="fixed"&&s.position!=="absolute"){v=Math.max(v,q.bottom+(window.pageYOffset||0)+(parseFloat(s.marginBottom)||0));break;}}}' +
  'return Math.ceil(v)}function r(){try{parent.postMessage({__fc:1,h:h()},"*")}catch(e){}}' +
  'if(typeof ResizeObserver!=="undefined"){var o=new ResizeObserver(r);' +
  "o.observe(document.documentElement);if(document.body)o.observe(document.body);" +
  "if(f&&document.body)for(var c=document.body.firstElementChild;c;c=c.nextElementSibling)o.observe(c);}" +
  "setTimeout(r,80);r();" +
  SETTLED +
  NOTE_MODE +
  LINK_GUARD +
  'addEventListener("message",function(e){var m=e.data;if(!m||m.__fc!==2)return;var a=null;' +
  "try{var el=document.elementFromPoint(m.x-(window.pageXOffset||0),m.y-(window.pageYOffset||0));" +
  "if(el&&el!==document.documentElement){var p=[],n=el;" +
  "while(n&&n.nodeType===1&&n!==document.documentElement){var s=n.tagName.toLowerCase();" +
  'if(n.id&&window.CSS&&CSS.escape){p.unshift(s+"#"+CSS.escape(n.id));break;}' +
  "if(n!==document.body){var i=1,k=n;while((k=k.previousElementSibling))if(k.tagName===n.tagName)i++;" +
  's+=":nth-of-type("+i+")";}p.unshift(s);n=n.parentElement;}' +
  'while(p.length>1&&p.join(" > ").length>1000)p.shift();' +
  'a={selector:p.join(" > "),text:(el.innerText||el.textContent||"").replace(/\\s+/g," ").trim().slice(0,120)};}' +
  '}catch(x){a=null}try{parent.postMessage({__fc:3,id:m.id,anchor:a},"*")}catch(x){console.error(x)}});' +
  "})()<" +
  "/script>";

/**
 * Variants are meant to stand still, and on the canvas the frame takes no
 * pointer, so no hover could ever show. Every animation jumps to its last
 * frame and every transition finishes at once, which also spares the page the
 * transitions a load sets off as the layout settles.
 */
const STILL =
  "<style>*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;" +
  "animation-iteration-count:1!important;transition-duration:0s!important;" +
  "transition-delay:0s!important}</style>";

/** The height of one screen of a variant, from its `vh` in px. */
export const screenHeight = (vh: number) => {
  return Math.round((vh || projectView.vh || 9) * 100);
};

const withBase = (html: string, baseHref: string) => {
  if (!baseHref) return html;
  const base = '<base href="' + baseHref + '">';
  return /<head(\s[^>]*)?>/i.test(html)
    ? html.replace(/<head(\s[^>]*)?>/i, (m) => {
        return m + base;
      })
    : html.replace(/^\s*(<!doctype[^>]*>)?/i, (start) => {
        return start.trimEnd() + base;
      });
};

/**
 * Viewport units are resolved against the variant's own size before it
 * loads: `min-height: 100vh` inside a hero would otherwise feed back into
 * the auto-growing frame and never settle. `growing` is for a frame sized from
 * what the page reports; the single view's frame has the stage's height.
 */
export const transform = (
  html: string,
  baseHref: string,
  vw: number,
  vh: number,
  growing = false,
) => {
  const VH = vh || projectView.vh || 9;
  const VW = vw || projectView.vw || 14.4;
  const out = withBase(replaceViewportUnits(html, VW, VH, growing), baseHref);
  return (
    out + (growing ? STILL : "") + reporter(growing ? screenHeight(vh) : 0)
  );
};
