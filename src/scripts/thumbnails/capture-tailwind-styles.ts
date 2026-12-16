/**
 * A cover styled by a script - Tailwind's Play CDN - is bare HTML in the card's
 * frame, which runs nothing. Its styles are worked out in a second frame that
 * runs scripts but is sealed off from the app, and only the CSS it ends up with
 * comes back. That CSS is added to the card's own frame, which stays the frame
 * it always was, so drawing and showing the card work as for any other.
 */

/** How long the helper frame gets to load the script and settle. */
const CAPTURE_LIMIT_MS = 10000;

/** Polled inside the helper frame until the generated CSS stops changing. */
const COLLECT =
  "(function(){var last=-1,still=0,tries=0;function css(){var out=[];" +
  'document.querySelectorAll("style").forEach(function(s){' +
  'if((s.getAttribute("type")||"").indexOf("tailwind")===-1&&s.textContent)out.push(s.textContent)});return out}' +
  'function tick(){var found=css(),size=found.join("").length;tries++;' +
  "if(size>0&&size===last)still++;else still=0;last=size;" +
  'if(still>=2||tries>=30){try{parent.postMessage({__fcStyles:TOKEN,css:found},"*")}catch(e){console.error(e)}return}' +
  "setTimeout(tick,200)}" +
  'if(document.readyState==="complete")tick();else addEventListener("load",tick)})()';

const MARKER = "data-fc-script-styles";

/**
 * The styles land after the page has been drawn bare, so every transition on
 * it would animate from bare to styled - colours drifting, buttons growing,
 * things sliding into place - and a picture taken meanwhile keeps the middle
 * of it. As on the canvas, everything jumps straight to its finished state.
 */
const STILL =
  "*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;" +
  "animation-iteration-count:1!important;transition-duration:0s!important;" +
  "transition-delay:0s!important}";

const captured = new WeakMap<HTMLElement, Promise<string[]>>();

const withBase = (html: string, base: string): string => {
  const tag = `<base href="${base}">`;
  return /<head(\s[^>]*)?>/i.test(html)
    ? html.replace(/<head(\s[^>]*)?>/i, (open) => open + tag)
    : tag + html;
};

/**
 * Loads the variant in a frame that may run its scripts but shares nothing
 * with the app, and waits for the CSS the scripts generate. Only CSS that the
 * file does not already carry is kept.
 */
const capture = async (address: string): Promise<string[]> => {
  const answer = await fetch(address, { cache: "no-store" });
  if (!answer.ok)
    throw new Error(`the variant could not be read (${answer.status})`);
  const html = await answer.text();
  const token = Math.random().toString(36).slice(2);
  const base = new URL(".", new URL(address, window.location.href)).href;
  const script =
    `<script>${COLLECT.replace("TOKEN", JSON.stringify(token))}</` + "script>";

  const helper = document.createElement("iframe");
  helper.setAttribute("sandbox", "allow-scripts");
  helper.style.cssText =
    "position:fixed;left:-20000px;top:0;width:1440px;height:900px;border:0";

  try {
    const found = await new Promise<string[]>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        window.removeEventListener("message", listen);
        reject(new Error("the styling script did not finish"));
      }, CAPTURE_LIMIT_MS);
      const listen = (event: MessageEvent) => {
        const data = event.data as { __fcStyles?: string; css?: unknown };
        if (
          event.source !== helper.contentWindow ||
          data?.__fcStyles !== token
        ) {
          return;
        }
        window.clearTimeout(timer);
        window.removeEventListener("message", listen);
        resolve(
          Array.isArray(data.css)
            ? data.css.filter((c) => typeof c === "string")
            : [],
        );
      };
      window.addEventListener("message", listen);
      helper.srcdoc = withBase(html, base) + script;
      document.body.append(helper);
    });
    const added = found.filter((css) => !html.includes(css.trim()));
    if (added.length === 0)
      throw new Error("the styling script produced no CSS");
    return added;
  } finally {
    helper.remove();
  }
};

/** Puts the CSS into the card's frame, again after every load of it. */
const apply = (frame: HTMLIFrameElement, css: string[]): void => {
  const inject = () => {
    const doc = frame.contentDocument;
    if (!doc?.head || doc.head.querySelector(`[${MARKER}]`)) return;
    const style = doc.createElement("style");
    style.setAttribute(MARKER, "");
    style.textContent = STILL + "\n" + css.join("\n");
    doc.head.append(style);
  };
  inject();
  frame.addEventListener("load", inject);
};

/**
 * The styles for one card, worked out once. Resolves when the card's frame
 * has them; rejects when they could not be had, and the card then shows its
 * frame as it is.
 */
export const scriptStylesReady = (card: HTMLElement): Promise<string[]> => {
  const known = captured.get(card);
  if (known) return known;

  const address = card.dataset.variant;
  const promise = (async () => {
    if (!address) throw new Error("the card names no variant");
    const css = await capture(address);
    const frame = card.querySelector("iframe");
    if (frame) apply(frame, css);
    card.setAttribute("data-captured", "");
    return css;
  })();
  captured.set(card, promise);
  promise.catch((error: unknown) => {
    console.error(error);
    card.setAttribute("data-capture-failed", "");
  });
  return promise;
};

/** Starts on every card whose cover needs it, so none waits for its turn. */
export const styleScriptCovers = (root: ParentNode = document): void => {
  root
    .querySelectorAll<HTMLElement>(".thumb[data-styled-by-script]")
    .forEach((card) => {
      if (card.querySelector("iframe")) void scriptStylesReady(card);
    });
};
