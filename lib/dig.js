const propertyNameExtension = require("./property-name-extension.js");
const propertyValueExtension = require("./property-value-extension.js");

const operations = {
  Exist: (a) => a !== undefined,
  NotExist: (a) => a === undefined,
  "=": (a, b) => a === b,
  "!=": (a, b) => a !== b,
  ">": (a, b) => typeof a === typeof b && a > b,
  "<": (a, b) => typeof a === typeof b && a < b,
  ">=": (a, b) => typeof a === typeof b && a >= b,
  "<=": (a, b) => typeof a === typeof b && a <= b,
};

function _asArray(obj) {
  if (Array.isArray(obj)) return obj;
  if (obj === undefined || obj === null) return [];
  return [obj];
}

// Wraps a generated parser so that each distinct text is parsed only once.
function memoize({ parse }) {
  const cache = new Map();
  return (text) => {
    if (!cache.has(text)) {
      try {
        cache.set(text, parse(text));
      } catch (error) {
        throw new Error(`SyntaxError while parsing "${text}".\n${error.message}`);
      }
    }
    return cache.get(text);
  };
}

// Resolves a JSON Pointer against own properties only; undefined if there is no such value.
function get(value, pointer) {
  for (const token of pointer.split("/").slice(1)) {
    const key = token.replace(/~1/g, "/").replace(/~0/g, "~");
    if (typeof value !== "object" || value === null || !Object.hasOwn(value, key)) return undefined;
    value = value[key];
  }
  return value;
}

function query(pointer, root, current) {
  if (pointer === ".") return current;
  if (pointer === "/") return root;
  if (pointer.startsWith("/")) return get(root, pointer);
  return get(current, `/${pointer}`);
}

function matches({ pointer, op, value, conditions }, root, context) {
  if (op === "Or") return conditions.some((condition) => matches(condition, root, context));
  return operations[op](query(pointer, root, context), value);
}

// Resolves a parsed property name to a string, or undefined if any block is unresolvable.
function resolveProperty(property, root, current) {
  if (typeof property === "string") return property;

  let name = "";
  for (const segment of property) {
    const v = typeof segment === "string" ? segment : query(segment.pointer, root, current);
    if (!["string", "number", "boolean"].includes(typeof v)) return undefined;
    name += v;
  }
  return name;
}

// Property names may come from the source, so inherited names such as "constructor"
// and "__proto__" must behave like any other own property.
function define(body, name, value) {
  Object.defineProperty(body, name, {
    value,
    writable: true,
    enumerable: true,
    configurable: true,
  });
}

function processString(text, env, current) {
  const e = env.parseValue(text);
  if (!Array.isArray(e)) {
    const v = query(e.pointer, env.root, current);
    if (v === undefined) return { body: null, good: 0, fail: 1 };
    return { body: v, good: 1, fail: 0 };
  }

  let good = 0;
  let fail = 0;
  const body = e.map((a) => {
    if (a.pointer === undefined) return a;
    const target = query(a.pointer, env.root, current);
    if (target === undefined) {
      fail++;
      return "";
    }
    good++;
    return target;
  });
  return { body: body.join(""), good, fail };
}

function processArray(template, env, current) {
  const body = [];
  let good = 0;
  let fail = 0;

  for (const value of template) {
    const done = processValue(value, env, current);
    good += done.good;
    fail += done.fail;
    if (done.fail > 0 && done.good === 0) continue;
    body.push(done.body);
  }

  return { body, good, fail };
}

function processObject(template, env, current) {
  const body = {};
  // names whose value so far is a single array written in the template, not accumulated results
  const literalArrays = new Set();
  let good = 0;
  let fail = 0;

  function append(name, value, isLiteralArray) {
    if (!Object.hasOwn(body, name)) {
      // copied because later results are pushed to it, and it may belong to the source
      define(body, name, Array.isArray(value) ? [...value] : value);
      if (isLiteralArray) literalArrays.add(name);
      return;
    }
    if (!Array.isArray(body[name]) || literalArrays.delete(name)) define(body, name, [body[name]]);

    // an array resolved from the source is flattened, regardless of the order of accumulation
    if (Array.isArray(value) && !isLiteralArray) for (const v of value) body[name].push(v);
    else body[name].push(value);
  }

  for (const [name, value] of Object.entries(template)) {
    const { property, pointer, filter } = env.parseName(name);
    const target = query(pointer, env.root, current);
    // nothing can be resolved in a null context, so it is trimmed instead of leaving "{}"
    if (pointer === "." && (target === undefined || target === null)) fail++;

    for (const context of _asArray(target)) {
      if (!filter.every((condition) => matches(condition, env.root, context))) continue;

      const resolved = resolveProperty(property, env.root, context);
      if (resolved === undefined) {
        fail++;
        continue;
      }
      for (const val of _asArray(value)) {
        const done = processValue(val, env, context);
        good += done.good;
        fail += done.fail;
        if (done.fail > 0 && done.good === 0) continue;

        append(resolved, done.body, Array.isArray(val));
        // a resolved dynamic name counts as a success only when the property is output
        if (typeof property !== "string") good++;
      }
    }
  }

  return { body, good, fail };
}

// Every process* function returns { body, good, fail }, where good and fail count
// the resolved and unresolved pointers. A result with only failures is trimmed.
function processValue(value, env, current) {
  if (typeof value === "string") return processString(value, env, current);
  if (Array.isArray(value)) return processArray(value, env, current);
  if (typeof value === "object" && value !== null) return processObject(value, env, current);
  return { body: value, good: 0, fail: 0 };
}

module.exports = function dig(template, source) {
  const env = {
    root: source,
    parseName: memoize(propertyNameExtension),
    parseValue: memoize(propertyValueExtension),
  };
  return processObject(template, env, source);
};
