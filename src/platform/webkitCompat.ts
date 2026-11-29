//! Runtime polyfills for older WKWebView engines, notably macOS 12 Monterey (Safari 15.x).
//!
//! Application code avoids post-ES2020 built-ins directly (enforced by ESLint), but third-party
//! bundles such as Milkdown/Crepe and Mermaid still invoke ES2022–ES2024 methods (`toSorted`,
//! `toReversed`, `toSpliced`, `Object.hasOwn`, `URL.canParse`, etc.). Installing spec-compatible
//! fallbacks at startup prevents runtime crashes on macOS 12 while staying a no-op on modern engines.

export interface CompatTargets {
  arrayProto: Record<string, unknown>;
  stringProto: Record<string, unknown>;
  objectCtor: Record<string, unknown>;
  promiseCtor: Record<string, unknown>;
  urlCtor?: Record<string, unknown>;
}

function defineIfMissing(target: Record<string, unknown>, name: string, value: unknown): void {
  if (typeof target[name] === "function") return;
  Object.defineProperty(target, name, {
    value,
    writable: true,
    enumerable: false,
    configurable: true,
  });
}

function toIntegerOrInfinity(value: number): number {
  const num = Number(value);
  if (Number.isNaN(num) || num === 0) return 0;
  return Math.trunc(num);
}

/** Install missing ES2022–ES2024 / Safari 16–17 built-in methods onto the given targets. */
export function installWebkitCompat(targets: CompatTargets = defaultTargets()): void {
  defineIfMissing(targets.arrayProto, "at", function at<T>(this: ArrayLike<T>, index: number): T | undefined {
    const len = this.length >>> 0;
    const relative = toIntegerOrInfinity(index);
    const k = relative < 0 ? len + relative : relative;
    return k < 0 || k >= len ? undefined : this[k];
  });

  defineIfMissing(targets.stringProto, "at", function at(this: string, index: number): string | undefined {
    const str = String(this);
    const len = str.length;
    const relative = toIntegerOrInfinity(index);
    const k = relative < 0 ? len + relative : relative;
    return k < 0 || k >= len ? undefined : str[k];
  });

  defineIfMissing(
    targets.arrayProto,
    "findLast",
    function findLast<T>(
      this: ArrayLike<T>,
      predicate: (value: T, index: number, array: ArrayLike<T>) => unknown,
      thisArg?: unknown,
    ): T | undefined {
      if (typeof predicate !== "function") throw new TypeError("predicate must be a function");
      for (let i = (this.length >>> 0) - 1; i >= 0; i--) {
        const value = this[i];
        if (predicate.call(thisArg, value, i, this)) return value;
      }
      return undefined;
    },
  );

  defineIfMissing(
    targets.arrayProto,
    "findLastIndex",
    function findLastIndex<T>(
      this: ArrayLike<T>,
      predicate: (value: T, index: number, array: ArrayLike<T>) => unknown,
      thisArg?: unknown,
    ): number {
      if (typeof predicate !== "function") throw new TypeError("predicate must be a function");
      for (let i = (this.length >>> 0) - 1; i >= 0; i--) {
        if (predicate.call(thisArg, this[i], i, this)) return i;
      }
      return -1;
    },
  );

  defineIfMissing(
    targets.arrayProto,
    "toSorted",
    function toSorted<T>(this: readonly T[], compareFn?: (a: T, b: T) => number): T[] {
      if (compareFn !== undefined && typeof compareFn !== "function") {
        throw new TypeError("The comparison function must be either a function or undefined");
      }
      return Array.from(this).sort(compareFn);
    },
  );

  defineIfMissing(targets.arrayProto, "toReversed", function toReversed<T>(this: readonly T[]): T[] {
    return Array.from(this).reverse();
  });

  defineIfMissing(
    targets.arrayProto,
    "toSpliced",
    function toSpliced<T>(this: readonly T[], start?: number, deleteCount?: number, ...items: T[]): T[] {
      const copy = Array.from(this);
      if (arguments.length === 0) return copy;
      if (arguments.length === 1) {
        copy.splice(start as number);
      } else {
        copy.splice(start as number, deleteCount as number, ...items);
      }
      return copy;
    },
  );

  defineIfMissing(targets.arrayProto, "with", function arrayWith<T>(this: readonly T[], index: number, value: T): T[] {
    const copy = Array.from(this);
    const len = copy.length;
    const relative = toIntegerOrInfinity(index);
    const actual = relative < 0 ? len + relative : relative;
    if (!Number.isFinite(actual) || actual < 0 || actual >= len) {
      throw new RangeError("Invalid index");
    }
    copy[actual] = value;
    return copy;
  });

  defineIfMissing(targets.objectCtor, "hasOwn", function hasOwn(obj: object, prop: PropertyKey): boolean {
    if (obj === null || obj === undefined) {
      throw new TypeError("Cannot convert undefined or null to object");
    }
    return Object.prototype.hasOwnProperty.call(Object(obj), prop);
  });

  defineIfMissing(
    targets.objectCtor,
    "groupBy",
    function groupBy<T, K extends PropertyKey>(
      items: Iterable<T>,
      callbackFn: (item: T, index: number) => K,
    ): Partial<Record<K, T[]>> {
      if (typeof callbackFn !== "function") throw new TypeError("callbackFn must be a function");
      const groups: Record<PropertyKey, T[]> = Object.create(null);
      let index = 0;
      for (const item of items) {
        const key = callbackFn(item, index++);
        if (key in groups) groups[key].push(item);
        else groups[key] = [item];
      }
      return groups as Partial<Record<K, T[]>>;
    },
  );

  defineIfMissing(
    targets.promiseCtor,
    "withResolvers",
    function withResolvers<T>(this: PromiseConstructor): PromiseWithResolvers<T> {
      let resolve!: (value: T | PromiseLike<T>) => void;
      let reject!: (reason?: unknown) => void;
      const promise = new this<T>((res, rej) => {
        resolve = res;
        reject = rej;
      });
      return { promise, resolve, reject };
    },
  );

  if (targets.urlCtor) {
    defineIfMissing(targets.urlCtor, "canParse", function canParse(url: string | URL, base?: string | URL): boolean {
      try {
        if (base === undefined) new URL(url);
        else new URL(url, base);
        return true;
      } catch {
        return false;
      }
    });
  }
}

function defaultTargets(): CompatTargets {
  return {
    arrayProto: Array.prototype as unknown as Record<string, unknown>,
    stringProto: String.prototype as unknown as Record<string, unknown>,
    objectCtor: Object as unknown as Record<string, unknown>,
    promiseCtor: Promise as unknown as Record<string, unknown>,
    urlCtor: typeof URL === "function" ? (URL as unknown as Record<string, unknown>) : undefined,
  };
}

installWebkitCompat();
