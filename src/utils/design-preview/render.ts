import { readDescription, readName } from "@/utils/design-md";
import { renderSample } from "@/utils/design-preview/sample";
import { messagePage } from "@/utils/design-preview/shared";
import { renderSpec } from "@/utils/design-preview/spec";
import { pickSample } from "@/utils/design-roles";
import { readDesignTokens } from "@/utils/design-tokens";
import { planFonts } from "@/utils/font-substitutes";

export type PreviewView = "sample" | "spec";

export const previewView = (value: string | null): PreviewView =>
  value === "spec" ? "spec" : "sample";

/** Built on every request from the file as it is now: nothing is written to disk. */
export const renderPreview = (
  text: string,
  id: string,
  view: PreviewView,
): string => {
  const name = readName(text, id);
  const tokens = readDesignTokens(text, id);
  if (tokens.colors.length === 0 && tokens.typography.length === 0) {
    return messagePage(
      name,
      "This DESIGN.md has no colours or typography the preview can read.",
    );
  }

  const picks = pickSample(tokens);
  const plan = planFonts([
    ...tokens.typography,
    ...tokens.components.flatMap(([, component]) =>
      component.typography ? [component.typography] : [],
    ),
  ]);
  return view === "spec"
    ? renderSpec(name, readDescription(text), tokens, picks, plan)
    : renderSample(name, tokens, picks, plan);
};

export const previewResponse = (html: string, status = 200): Response =>
  new Response(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });

export const previewMessage = (text: string, status: number): Response =>
  previewResponse(messagePage("Preview", text), status);
