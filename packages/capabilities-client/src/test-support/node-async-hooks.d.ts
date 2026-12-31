// Minimal Node types for the test helpers. The package targets the browser and has no
// @types/node; vitest runs the helpers in Node, where the module exists at runtime.
declare module "node:async_hooks" {
  export class AsyncLocalStorage<T> {
    getStore(): T | undefined;
    run<R>(store: T, callback: (...args: any[]) => R, ...args: any[]): R;
  }
}