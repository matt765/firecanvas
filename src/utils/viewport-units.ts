const cssString = (quote: string) =>
  String.raw`${quote}[^${quote}\\\n]*(?:\\[\s\S][^${quote}\\\n]*)*${quote}?`;

/**
 * One pass over a style sheet. Everything but a number with a unit is matched
 * only to step over it: a url or a string may hold anything, and a name such as
 * `.min-h-\[100vh\]` has to keep matching the class in the markup. Every
 * alternative either fails at once or consumes what it looked at, so the time
 * stays linear on any input, and an unclosed token runs to the end, as in CSS.
 */
const CSS_TOKENS = new RegExp(
  [
    String.raw`/\*[\s\S]*?(?:\*/|$)`,
    cssString('"'),
    cssString("'"),
    String.raw`url\([^)"']*`,
    String.raw`data:[^\s)"'{}]*`,
    String.raw`(-?(?:\d+(?:\.\d+)?|\.\d+))\s*[dsl]?(vh|vw|vmin|vmax)\b`,
    String.raw`(?:[a-z_]|--|\\[\s\S])[\w-]*(?:\\[\s\S][\w-]*)*`,
    String.raw`[\d.]+`,
  ].join("|"),
  "gi",
);

const ATTRIBUTE_NAME = String.raw`[^\s/>][^\s/>=]*`;
const ATTRIBUTE_VALUE = String.raw`"[^"]*"?|'[^']*'?|[^\s>]*`;
const ATTRIBUTES = String.raw`(?:[\s/]+|${ATTRIBUTE_NAME}(?:\s*=\s*(?:${ATTRIBUTE_VALUE}))?)*(?:>|$)`;

const ATTRIBUTE = new RegExp(
  String.raw`(${ATTRIBUTE_NAME})(?:(\s*=\s*)(${ATTRIBUTE_VALUE}))?`,
  "g",
);

/**
 * One pass over a document, following how a browser splits it into tags:
 * comments and elements whose content is not markup are stepped over whole, a
 * style element gives its content, any other tag its attributes.
 */
const HTML_TOKENS = new RegExp(
  [
    String.raw`<!--[\s\S]*?(?:-->|$)`,
    String.raw`<(script|textarea|title)(?=[\s/>])${ATTRIBUTES}[\s\S]*?(?:</\1(?=[\s/>])|$)`,
    String.raw`(<style(?=[\s/>])${ATTRIBUTES})([\s\S]*?)(?=</style[\s/>]|$)`,
    String.raw`<[a-z][^\s/>]*${ATTRIBUTES}`,
  ].join("|"),
  "gi",
);

/**
 * Turns viewport units into pixels in a variant's styles and nowhere else, so
 * text, addresses and inline images reach the browser as they were written.
 * `vw` and `vh` are the size of one unit in px. `keepWidth` leaves `vw` to a
 * frame that is exactly as wide as the variant, so it follows a new width
 * without a reload.
 *
 * Kept free of Node imports: the browser draws thumbnails with the same rules.
 */
export const replaceViewportUnits = (
  html: string,
  vw: number,
  vh: number,
  keepWidth = false,
): string => {
  const factors: Record<string, number> = {
    vh,
    vw,
    vmin: Math.min(vw, vh),
    vmax: Math.max(vw, vh),
  };
  const resolveCss = (css: string): string =>
    css.replace(CSS_TOKENS, (token, value?: string, unit?: string) =>
      value === undefined ||
      unit === undefined ||
      (keepWidth && unit.toLowerCase() === "vw")
        ? token
        : `${parseFloat(value) * factors[unit.toLowerCase()]}px`,
    );
  const resolveAttributes = (tag: string): string =>
    tag.replace(
      ATTRIBUTE,
      (attribute, name: string, equals?: string, value = "") => {
        if (equals === undefined || name.toLowerCase() !== "style") {
          return attribute;
        }
        const quote = /^["']/.test(value) ? value[0] : "";
        return name + equals + quote + resolveCss(value.slice(quote.length));
      },
    );

  return html.replace(
    HTML_TOKENS,
    (token, skipped?: string, styleTag?: string, css = "") => {
      if (styleTag !== undefined) return styleTag + resolveCss(css);
      if (skipped !== undefined || token.startsWith("<!--")) return token;
      return resolveAttributes(token);
    },
  );
};

/**
 * The same substitution for `vh`, `dvh`, `svh` and `lvh`, made from inside a
 * frame that grows to fit its page, for styles the file's text does not hold:
 * CSS built in the browser, such as the Tailwind CDN's, and sheets loaded from
 * another address or from beside the file. The frame has no origin, so such a
 * sheet is unreadable until it is loaded again with `crossorigin`; when that
 * fails the original stays and keeps following the frame, as before. A linked
 * sheet that cannot be read is that expected case and is handled quietly,
 * since nearly every page loads its fonts from another address; anything else
 * that cannot be read is reported.
 *
 * Source text of a function that takes one screen in px, embedded in the
 * frame by the canvas and by the exported canvas file.
 */
export const VIEWPORT_UNITS_SOURCE =
  "(function(screen){var u=screen/100,n=/(-?(?:\\d+(?:\\.\\d+)?|\\.\\d+))\\s*[dsl]?vh\\b/gi;" +
  "function w(l){for(var i=0;i<l.length;i++){var r=l[i],s=r.style;if(s)for(var j=0;j<s.length;j++){" +
  'var p=s[j],v=s.getPropertyValue(p);if(/vh\\b/i.test(v)){var x=v.replace(n,function(m,a){return parseFloat(a)*u+"px"});' +
  "if(x!==v)s.setProperty(p,x,s.getPropertyPriority(p));}}if(r.cssRules)w(r.cssRules);}}" +
  "function c(){for(var i=0;i<document.styleSheets.length;i++){var h=document.styleSheets[i];try{w(h.cssRules)}catch(e){" +
  'var o=h.ownerNode;if(!o||o.tagName!=="LINK"){console.warn("Could not read a style sheet for its viewport units:",e)}' +
  'else if(!o.crossOrigin&&!o.dataset.fcUnits){o.dataset.fcUnits="1";' +
  '(function(o){var k=o.cloneNode();k.crossOrigin="anonymous";k.onload=function(){o.remove();c()};' +
  "k.onerror=function(){k.remove()};o.after(k)})(o);}}}}" +
  'c();if(typeof MutationObserver!=="undefined"&&document.head)new MutationObserver(c).observe(document.head,' +
  '{childList:true,subtree:true,characterData:true});addEventListener("load",c);})';

/**
 * Substitutes viewport units for pixels. A variant is never shown at the size
 * of a real window - it sits in a frame on the canvas, in a card, or in a sheet
 * being drawn - so a hero sized in `vh` would otherwise measure itself against
 * the wrong box and grow to the height of whatever is holding it.
 */
export const resolveViewportUnits = (
  html: string,
  width: number,
  height: number,
): string => replaceViewportUnits(html, width / 100, height / 100);
