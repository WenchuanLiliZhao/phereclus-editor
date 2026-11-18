/** KaTeX refuses to render unless the document reports standards mode when the library is imported. */
Object.defineProperty(document, "compatMode", { configurable: true, get: () => "CSS1Compat" });
