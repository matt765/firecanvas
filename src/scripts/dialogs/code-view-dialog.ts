import { apiErrorMessage, apiFetch } from "@/scripts/common/api";
import { dialogToast } from "@/scripts/dialogs/dialog-status";

/**
 * One dialog serves every variant on the page. The code is fetched fresh on
 * each open and written as text, so markup in a variant is shown, never run.
 */
export const initCodeViewDialog = () => {
  const dialog = document.getElementById(
    "fc-code-view",
  ) as HTMLDialogElement | null;
  if (!dialog || typeof dialog.showModal !== "function") return;

  const title = document.getElementById("fc-code-view-title") as HTMLElement;
  const pathText = document.getElementById("fc-code-view-path") as HTMLElement;
  const copy = document.getElementById("fc-code-view-copy") as HTMLElement;
  const close = document.getElementById("fc-code-view-close") as HTMLElement;
  const status = document.getElementById("fc-code-view-status") as HTMLElement;
  const wrap = document.getElementById("fc-code-view-wrap") as HTMLElement;
  const pre = document.getElementById("fc-code-view-pre") as HTMLElement;
  const code = document.getElementById("fc-code-view-code") as HTMLElement;
  const copyCode = document.getElementById(
    "fc-code-view-copy-code",
  ) as HTMLElement;

  let controller: AbortController | null = null;
  let copiedPathTimer: ReturnType<typeof setTimeout> | undefined = undefined;
  let copiedCodeTimer: ReturnType<typeof setTimeout> | undefined = undefined;
  let source = "";
  let shown: { slug: string; file: string; page: string } | null = null;

  const resetCopied = () => {
    clearTimeout(copiedPathTimer);
    clearTimeout(copiedCodeTimer);
    delete copy.dataset.copied;
    delete copyCode.dataset.copied;
  };

  const toast = dialogToast(dialog);

  const setStatus = (message: string, isError: boolean) => {
    status.textContent = message;
    status.setAttribute("role", isError ? "alert" : "status");
    status.classList.toggle("is-error", isError === true);
    status.hidden = !message;
    wrap.hidden = Boolean(message);
  };

  /** Past this size a plain text node is kept, so a huge file opens at once. */
  const HIGHLIGHT_LIMIT = 500000;

  const push = (target: Node, text: string, kind?: string) => {
    if (!text) return;
    if (!kind) {
      target.appendChild(document.createTextNode(text));
      return;
    }
    const span = document.createElement("span");
    span.className = "cv-" + kind;
    span.textContent = text;
    target.appendChild(span);
  };

  const paintTag = (target: Node, tag: string) => {
    const name = (/^<\/?[^\s>/]+/.exec(tag) as RegExpExecArray)[0];
    push(target, name, "tag");
    const rest = tag.slice(name.length);
    const parts = /("[^"]*"|'[^']*')|([^\s=/>"']+)(?=\s*=)/g;
    let last = 0;
    let match;
    while ((match = parts.exec(rest))) {
      push(target, rest.slice(last, match.index));
      push(target, match[0], match[1] ? "string" : "attr");
      last = parts.lastIndex;
    }
    const tail = rest.slice(last);
    const end = /\/?>$/.exec(tail);
    const endAt = end ? end.index : tail.length;
    push(target, tail.slice(0, endAt));
    push(target, tail.slice(endAt), "tag");
  };

  /**
   * A cheap pass over the markup only: tags, attributes, quoted values and
   * comments. Script and style bodies are left plain rather than guessed at.
   * Every piece is written as text, so nothing in the file is ever parsed.
   */
  const highlight = (text: string) => {
    const out = document.createDocumentFragment();
    const tags = /<!--[\s\S]*?-->|<![^>]*>|<\/?[a-zA-Z][^>]*>/g;
    let last = 0;
    let match;
    while ((match = tags.exec(text))) {
      push(out, text.slice(last, match.index));
      if (match[0][1] === "!") {
        push(out, match[0], "comment");
      } else {
        paintTag(out, match[0]);
        const raw = /^<(script|style)\b/i.exec(match[0]);
        if (raw) {
          const close = text
            .toLowerCase()
            .indexOf("</" + raw[1].toLowerCase(), tags.lastIndex);
          const stop = close === -1 ? text.length : close;
          push(out, text.slice(tags.lastIndex, stop));
          tags.lastIndex = stop;
        }
      }
      last = tags.lastIndex;
    }
    push(out, text.slice(last));
    return out;
  };

  const variantUrl = (slug: string, file: string, page: string) =>
    "/variant/" +
    encodeURIComponent(slug) +
    "/" +
    (page ? encodeURIComponent(page) + "/" : "") +
    file.split("/").map(encodeURIComponent).join("/") +
    "?download";

  /** A refresh keeps the code and the scroll place until the new text is in. */
  const load = async (
    slug: string,
    file: string,
    page: string,
    refresh = false,
  ) => {
    if (controller) controller.abort();
    const mine = new AbortController();
    controller = mine;
    if (!refresh) {
      code.textContent = "";
      source = "";
      setStatus("Loading…", false);
    }
    try {
      const response = await apiFetch(variantUrl(slug, file, page), {
        signal: mine.signal,
        cache: "no-store",
      });
      if (controller !== mine) return;
      if (!response.ok) {
        setStatus("Could not load the file (" + response.status + ")", true);
        return;
      }
      const text = await response.text();
      if (controller !== mine) return;
      source = text;
      if (text.length > HIGHLIGHT_LIMIT) code.textContent = text;
      else code.replaceChildren(highlight(text));
      setStatus("", false);
      if (refresh) return;
      pre.scrollTop = 0;
      pre.scrollLeft = 0;
    } catch (error) {
      if (mine.signal.aborted) return;
      console.error(error);
      setStatus(apiErrorMessage(error), true);
    }
  };

  copy.addEventListener("click", async () => {
    if (!navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(copy.dataset.path || "");
      copy.dataset.copied = "";
      clearTimeout(copiedPathTimer);
      copiedPathTimer = setTimeout(() => {
        delete copy.dataset.copied;
      }, 1500);
      toast("Path copied");
    } catch (error) {
      console.error(error);
      toast("Could not copy the path", "error");
    }
  });

  copyCode.hidden = !navigator.clipboard;
  copyCode.addEventListener("click", async () => {
    if (!navigator.clipboard || !source) return;
    try {
      await navigator.clipboard.writeText(source);
      copyCode.dataset.copied = "";
      clearTimeout(copiedCodeTimer);
      copiedCodeTimer = setTimeout(() => {
        delete copyCode.dataset.copied;
      }, 1500);
      toast("Code copied");
    } catch (error) {
      console.error(error);
      toast("Could not copy the code", "error");
    }
  });

  /** Escape closes natively; this drops a request that is still on its way. */
  dialog.addEventListener("close", () => {
    if (controller) controller.abort();
    controller = null;
    code.textContent = "";
    source = "";
    shown = null;
    resetCopied();
  });

  document.addEventListener("firecanvas:variant-changed", (event) => {
    const { file } = (event as CustomEvent<{ file: string }>).detail;
    if (shown && shown.file === file) {
      load(shown.slug, file, shown.page, true);
    }
  });

  window.fcCodeView = {
    open: ({ slug, file, path, page }) => {
      shown = { slug, file, page: page || "" };
      title.textContent = file;
      pathText.textContent = path || "";
      copy.dataset.path = path || "";
      copy.hidden = !path || !navigator.clipboard;
      resetCopied();
      if (!dialog.open) dialog.showModal();
      close.focus();
      load(slug, file, page || "");
    },
  };
};
