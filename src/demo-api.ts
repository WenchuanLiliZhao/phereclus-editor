export interface DemoApi {
  getMarkdown(): string;
  setSource(text: string): void;
}

declare global {
  interface Window {
    __demo?: DemoApi;
  }
}
