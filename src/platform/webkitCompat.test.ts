import { describe, expect, it } from "vitest";
import { installWebkitCompat, type CompatTargets } from "./webkitCompat";

function createFreshTargets(): CompatTargets {
  return {
    arrayProto: {},
    stringProto: {},
    objectCtor: {},
    promiseCtor: {},
    urlCtor: {},
  };
}

describe("installWebkitCompat", () => {
  it("polyfills ES2023 non-mutating array methods without mutating the source array", () => {
    const targets = createFreshTargets();
    installWebkitCompat(targets);

    const toSorted = targets.arrayProto.toSorted as (this: number[], cmp?: (a: number, b: number) => number) => number[];
    const toReversed = targets.arrayProto.toReversed as (this: number[]) => number[];
    const toSpliced = targets.arrayProto.toSpliced as (this: number[], start?: number, del?: number, ...items: number[]) => number[];
    const arrayWith = targets.arrayProto.with as (this: number[], index: number, value: number) => number[];

    const source = [3, 1, 2];
    expect(toSorted.call(source, (a, b) => a - b)).toEqual([1, 2, 3]);
    expect(source).toEqual([3, 1, 2]);
    expect(() => toSorted.call(source, null as unknown as (a: number, b: number) => number)).toThrow(TypeError);

    expect(toReversed.call(source)).toEqual([2, 1, 3]);
    expect(source).toEqual([3, 1, 2]);

    expect(toSpliced.call(source)).toEqual([3, 1, 2]);
    expect(toSpliced.call(source, 1)).toEqual([3]);
    expect(toSpliced.call(source, 1, 1, 9, 8)).toEqual([3, 9, 8, 2]);
    expect(source).toEqual([3, 1, 2]);

    expect(arrayWith.call(source, -1, 9)).toEqual([3, 1, 9]);
    expect(source).toEqual([3, 1, 2]);
    expect(() => arrayWith.call(source, 5, 9)).toThrow(RangeError);
    expect(() => arrayWith.call(source, -4, 9)).toThrow(RangeError);
  });

  it("polyfills Safari 15.0–15.3 array, string, and Object helpers", () => {
    const targets = createFreshTargets();
    installWebkitCompat(targets);

    const arrayAt = targets.arrayProto.at as (this: string[], index: number) => string | undefined;
    const stringAt = targets.stringProto.at as (this: string, index: number) => string | undefined;
    const findLast = targets.arrayProto.findLast as (this: number[], fn: (v: number) => boolean) => number | undefined;
    const findLastIndex = targets.arrayProto.findLastIndex as (this: number[], fn: (v: number) => boolean) => number;
    const hasOwn = targets.objectCtor.hasOwn as (obj: object, prop: PropertyKey) => boolean;

    expect(arrayAt.call(["a", "b", "c"], -1)).toBe("c");
    expect(arrayAt.call(["a", "b", "c"], 3)).toBeUndefined();
    expect(stringAt.call("xyz", -1)).toBe("z");
    expect(stringAt.call("xyz", -4)).toBeUndefined();

    expect(findLast.call([1, 2, 3, 2], (v) => v === 2)).toBe(2);
    expect(findLastIndex.call([1, 2, 3, 2], (v) => v === 2)).toBe(3);
    expect(findLastIndex.call([1, 2, 3], (v) => v === 9)).toBe(-1);

    const proto = { inherited: true };
    const obj = Object.create(proto);
    obj.own = 1;
    expect(hasOwn(obj, "own")).toBe(true);
    expect(hasOwn(obj, "inherited")).toBe(false);
    expect(() => hasOwn(null as unknown as object, "a")).toThrow(TypeError);
  });

  it("polyfills URL.canParse, Object.groupBy, and Promise.withResolvers", async () => {
    const targets = createFreshTargets();
    installWebkitCompat(targets);

    const canParse = targets.urlCtor!.canParse as (url: string, base?: string) => boolean;
    expect(canParse("https://example.com/a")).toBe(true);
    expect(canParse("not a url")).toBe(false);
    expect(canParse("/path", "https://example.com")).toBe(true);
    expect(canParse("/path", "bad-base")).toBe(false);

    const groupBy = targets.objectCtor.groupBy as (items: Iterable<string>, fn: (v: string) => string) => Record<string, string[]>;
    expect(groupBy(["a", "bb", "c"], (s) => String(s.length))).toEqual({ "1": ["a", "c"], "2": ["bb"] });

    const withResolvers = targets.promiseCtor.withResolvers as (this: PromiseConstructor) => PromiseWithResolvers<string>;
    const deferred = withResolvers.call(Promise);
    deferred.resolve("ok");
    await expect(deferred.promise).resolves.toBe("ok");
  });

  it("installs non-enumerable methods and never overwrites existing native implementations", () => {
    const nativeToSorted = () => ["native"];
    const targets = createFreshTargets();
    targets.arrayProto.toSorted = nativeToSorted;
    installWebkitCompat(targets);

    expect(targets.arrayProto.toSorted).toBe(nativeToSorted);
    expect(Object.keys(targets.arrayProto)).toEqual(["toSorted"]);
  });
});
