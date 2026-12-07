/**
 * The formula face.
 *
 * A formula is set with MathJax, in TeX Gyre Bonum, at the em of its
 * line. The ex is that face's own x-height, the middle the type scale reads
 * on the math face, so a length taken in ex stays with the letters. The
 * upright letters are the reading face, so the ascender and the descender
 * of the two faces meet, and the math italic may stand across the middle
 * line of the reading, as the type scale allows. A display is centered in
 * the measure by the shift TeX uses, half of the width that remains after
 * the formula, and a display that does not fit the measure breaks. The TeX input is the kernel, ams, the
 * extensions that input fetches when a command asks for them, and
 * mathtools. They are loaded here at the start, because this bundle has
 * no component loader. An unknown command stays an error, so the field can
 * say the source cannot be read. The extension that writes HTML attributes
 * into the page is left out.
 *
 * A letter such as a calligraphic A is not in the first face file. Its
 * metrics arrive in a second file. Those files are read before the first
 * formula, so a command is not reported as unreadable while its face is
 * still on the way.
 */

import { mathjax } from "@mathjax/src/js/mathjax.js";
import { TeX } from "@mathjax/src/js/input/tex.js";
import { CHTML } from "@mathjax/src/js/output/chtml.js";
import { browserAdaptor } from "@mathjax/src/js/adaptors/browserAdaptor.js";
import { HTMLHandler } from "@mathjax/src/js/handlers/html/HTMLHandler.js";
import { MathJaxBonumFont } from "@mathjax/mathjax-bonum-font/js/chtml.js";
import "@mathjax/src/js/input/tex/ams/AmsConfiguration.js";
import "@mathjax/src/js/input/tex/newcommand/NewcommandConfiguration.js";
import "@mathjax/src/js/input/tex/textmacros/TextMacrosConfiguration.js";
import "@mathjax/src/js/input/tex/configmacros/ConfigMacrosConfiguration.js";
import "@mathjax/src/js/input/tex/action/ActionConfiguration.js";
import "@mathjax/src/js/input/tex/amscd/AmsCdConfiguration.js";
import "@mathjax/src/js/input/tex/bbox/BboxConfiguration.js";
import "@mathjax/src/js/input/tex/boldsymbol/BoldsymbolConfiguration.js";
import "@mathjax/src/js/input/tex/braket/BraketConfiguration.js";
import "@mathjax/src/js/input/tex/bussproofs/BussproofsConfiguration.js";
import "@mathjax/src/js/input/tex/cancel/CancelConfiguration.js";
import "@mathjax/src/js/input/tex/color/ColorConfiguration.js";
import "@mathjax/src/js/input/tex/enclose/EncloseConfiguration.js";
import "@mathjax/src/js/input/tex/extpfeil/ExtpfeilConfiguration.js";
import "@mathjax/src/js/input/tex/mathtools/MathtoolsConfiguration.js";
import "@mathjax/src/js/input/tex/mhchem/MhchemConfiguration.js";
import "@mathjax/src/js/input/tex/unicode/UnicodeConfiguration.js";
import "@mathjax/src/js/input/tex/verb/VerbConfiguration.js";

const dynamicFace = import.meta.glob("../../../../node_modules/@mathjax/mathjax-bonum-font/mjs/chtml/dynamic/*.js", {
  eager: true,
});

const packages = [
  "base",
  "ams",
  "newcommand",
  "textmacros",
  "configmacros",
  "boldsymbol",
  "mathtools",
  "action",
  "amscd",
  "bbox",
  "braket",
  "bussproofs",
  "cancel",
  "color",
  "enclose",
  "extpfeil",
  "mhchem",
  "unicode",
  "verb",
];

export type FormulaDrawing = { ok: true; node: HTMLElement; failed: boolean } | { ok: false };

type Place = (drawing: FormulaDrawing) => void;

let ready = false;
let tex: TeX<HTMLElement, Text, Document> | null = null;
let chtml: CHTML<HTMLElement, Text, Document> | null = null;
let html: ReturnType<typeof mathjax.document> | null = null;
let preface = "";

/** The notebook's macros, written in front of every formula. */
export function setFormulaMacros(source: string): void {
  preface = source;
}

/** A command or an environment the formula face already knows. */
export type FormulaName = { readonly name: string };

type NamedMap = { map?: Map<string, unknown> };
type Configured = { _configuration?: Iterable<{ item: NamedMap }> };

let catalog: { commands: FormulaName[]; environments: FormulaName[] } | null = null;

function listed(handler: Configured | undefined): FormulaName[] {
  const names = new Set<string>();
  for (const entry of handler?._configuration ?? []) {
    for (const name of entry.item.map?.keys() ?? []) {
      if (/^[A-Za-z]+$/.test(name)) names.add(name);
    }
  }
  return [...names].sort().map((name) => ({ name }));
}

/**
 * The commands and the environments the loaded TeX packages define.
 * A macro this folder adds is not among them. The caller supplies those.
 */
export function formulaCatalog(): { commands: readonly FormulaName[]; environments: readonly FormulaName[] } {
  if (catalog) return catalog;
  engine();
  const handlers = tex?.parseOptions.handlers as { get(name: string): Configured | undefined } | undefined;
  catalog = {
    commands: listed(handlers?.get("macro")),
    environments: listed(handlers?.get("environment")),
  };
  return catalog;
}

function prepared(latex: string): string {
  return preface === "" ? latex : `${preface}${latex}`;
}

function fontRoot(): string {
  const base = import.meta.env.BASE_URL;
  return `${base.endsWith("/") ? base : `${base}/`}mathjax-bonum`;
}

/* The ex of a formula.

   The type scale reads the middle of the math face as the ascent of its x.
   That ascent is the face's x-height, and the ex is that height of the em. */

/* Alpha.

   TeX Gyre Bonum draws italic alpha with the same single-story form as italic a.
   The four alphas are the New Computer Modern outlines, scaled by the ratio of
   the x-heights, 485/431, and shifted so the left edge sits at 80. The advance
   is that right edge plus a side bearing of 70. The skew is New Computer Modern's,
   scaled by the same ratio, so an accent stays on the rising stroke. Italic a
   is left as it is. The records are height, depth, width, and skew. */

const alphaFit: Record<number, [number, number, number, { sk: number }]> = {
  0x03b1: [0.497, 0.012, 0.814, { sk: 0.035 }],
  0x1d6c2: [0.509, 0.009, 0.962, { sk: 0.017 }],
  0x1d6fc: [0.497, 0.012, 0.781, { sk: 0.081 }],
  0x1d736: [0.509, 0.009, 0.89, { sk: 0.066 }],
};

function fitAlpha(font: object): void {
  const chars = (font as { variant?: { normal?: { chars?: Record<number, unknown> } } }).variant?.normal?.chars;
  if (!chars) return;
  for (const point of Object.keys(alphaFit)) {
    const code = Number(point);
    chars[code] = alphaFit[code];
  }
}

function formulaEx(em: number): number {
  const height = chtml?.font.params.x_height;
  if (typeof height !== "number" || !(height > 0)) return em / 2;
  return em * height;
}

function installFaces(output: CHTML<HTMLElement, Text, Document>) {
  if (Object.keys(dynamicFace).length === 0) {
    throw new Error("The formula face has no metric files.");
  }
  /* A letter that is still waiting for its file is stored on the parent face.
     The synchronous retry deletes the child's copy and then finds the parent
     again, so it never returns. The files are already read, and their metrics
     are applied here. */
  mathjax.asyncIsSynchronous = false;
  type FaceFile = { setup?: (font: object) => void };
  const face = output.font.constructor as unknown as {
    dynamicFiles?: Record<string, FaceFile>;
    dynamicExtensions?: { values(): Iterable<{ files: Record<string, FaceFile> }> };
  };
  const files = Object.values(face.dynamicFiles ?? {});
  for (const extension of face.dynamicExtensions?.values() ?? []) {
    files.push(...Object.values(extension.files));
  }
  for (const file of files) file.setup?.(output.font);
}

function engine(): NonNullable<typeof html> {
  if (ready && html && tex && chtml) return html;
  tex = new TeX({ packages });
  chtml = new CHTML({
    fontData: MathJaxBonumFont,
    fontURL: fontRoot(),
    displayAlign: "center",
    displayOverflow: "linebreak",
    linebreaks: { inline: true, width: "100%", lineleading: 0.2 },
  });
  installFaces(chtml);
  fitAlpha(chtml.font);
  /* The handler list accepts a document only when it is an instance of the
     window's Document. A test document is not, so the document is built from
     the handler directly. The same call is what the list would make. */
  html = new HTMLHandler(browserAdaptor()).create(document, { InputJax: tex, OutputJax: chtml });
  ready = true;
  return html;
}

function mountStyles() {
  const sheet = chtml?.styleSheet(engine());
  if (sheet instanceof HTMLElement && sheet.parentNode == null) document.head.appendChild(sheet);
}

function elementOf(node: unknown): HTMLElement | null {
  return node instanceof HTMLElement ? node : null;
}

function failed(node: HTMLElement): boolean {
  return node.tagName.toLowerCase() === "mjx-merror" || node.querySelector("mjx-merror") != null;
}

/** A drawing that is only space is not a formula. A bare backslash is drawn that way, and keeping it would leave an invisible atom. */
function visible(node: HTMLElement): boolean {
  return (node.textContent ?? "").replace(/\u00a0/g, " ").trim() !== "";
}

function isRetry(error: unknown): boolean {
  return typeof error === "object" && error !== null && "retry" in error && error.retry instanceof Promise;
}

function deliver(node: unknown, place: Place) {
  mountStyles();
  const element = elementOf(node);
  if (!element) {
    place({ ok: false });
    return;
  }
  place({ ok: true, node: element, failed: failed(element) });
}

/** Why a source did not draw. `retry` means a face file is still due. `error` is the text MathJax reports. */
export function formulaDiagnosis(latex: string): string {
  try {
    const node = elementOf(engine().convert(prepared(latex), { display: false }));
    mountStyles();
    if (!node) return "no-node";
    if (failed(node)) return `error: ${(node.textContent ?? "").replace(/\s+/g, " ").slice(0, 160)}`;
    if (!visible(node)) return "blank";
    return "ok";
  } catch (error) {
    if (isRetry(error)) return "retry";
    const message = error instanceof Error ? error.message : String(error);
    return `throw: ${message.replace(/\s+/g, " ").slice(0, 160)}`;
  }
}

/** Whether MathJax can read `latex`. An empty string is not a failure. A face that has not arrived yet is not a reading, so the source is not treated as good. */
export function formulaReads(latex: string, display: boolean): boolean {
  if (latex.trim() === "") return true;
  const options = { display };
  try {
    const node = elementOf(engine().convert(prepared(latex), options));
    mountStyles();
    return node != null && !failed(node) && visible(node);
  } catch {
    return false;
  }
}

/** Draw `latex`. The callback may run after a face file arrives. A later call does not cancel this one; the caller drops a stale result. */
export function drawFormula(latex: string, display: boolean, width: number | null, em: number, place: Place) {
  const documentMath = engine();
  const options = {
    display,
    em,
    ex: formulaEx(em),
    ...(width != null ? { containerWidth: width } : {}),
  };
  try {
    deliver(documentMath.convert(prepared(latex), options), place);
  } catch (error) {
    if (!isRetry(error)) {
      place({ ok: false });
      return;
    }
    void documentMath.convertPromise(prepared(latex), options).then(
      (node) => deliver(node, place),
      () => place({ ok: false }),
    );
  }
}
