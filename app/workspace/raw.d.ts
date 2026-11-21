/** A Markdown file imported as its text. Vite and Vitest resolve the query. */
declare module "*.md?raw" {
  const text: string;
  export default text;
}
