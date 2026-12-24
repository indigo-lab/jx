const jsonpointer = require("jsonpointer");
const propertyNameExtension = require("./property-name-extension.js");
const propertyValueExtension = require("./property-value-extension.js");

function _asArray(obj) {
  if (Array.isArray(obj)) return obj;
  if (obj === undefined || obj === null) return [];
  return [obj];
}

function query(pointer, root, current) {
  if (pointer === ".") return current;
  if (pointer === "/") return root;
  if (pointer.startsWith("/")) return jsonpointer.get(root, pointer);
  return jsonpointer.get(current, `/${pointer}`);
}

function processName(name, root, current) {
  let e;
  try {
    e = propertyNameExtension.parse(name);
  } catch (error) {
    throw new Error(`SyntaxError while parsing "${name}".\n${error.message}`);
  }
  e.contexts = _asArray(query(e.pointer, root, current));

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

  const matches = ({ pointer, op, value, conditions }, context) =>
    op === "Or"
      ? conditions.some((condition) => matches(condition, context))
      : operations[op](query(pointer, root, context), value);

  for (const condition of e.filter)
    e.contexts = e.contexts.filter((context) => matches(condition, context));

  return e;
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
function append(body, name, value) {
  if (!Object.prototype.hasOwnProperty.call(body, name))
    Object.defineProperty(body, name, {
      value,
      writable: true,
      enumerable: true,
      configurable: true,
    });
  else if (Array.isArray(body[name])) body[name].push(value);
  else body[name] = [body[name], value];
}

function processValue(value, root, current) {
  if (typeof value !== "string") return { body: value, good: 0, fail: 0 };

  let e;
  try {
    e = propertyValueExtension.parse(value);
  } catch (error) {
    throw new Error(`SyntaxError while parsing "${value}".\n${error.message}`);
  }
  if (!Array.isArray(e)) {
    const v = query(e.pointer, root, current);
    if (v === undefined) return { body: null, good: 0, fail: 1 };
    return { body: v, good: 1, fail: 0 };
  }
  let good = 0;
  let fail = 0;
  const body = e.map((a) => {
    if (a.pointer === undefined) return a;
    const target = query(a.pointer, root, current);
    if (target === undefined) {
      fail++;
      return "";
    }
    good++;
    return target;
  });
  return { body: body.join(""), good, fail };
}

function dig(template, root, current) {
  const body = {};
  let good = 0;
  let fail = 0;

  for (const [name, value] of Object.entries(template)) {
    const { contexts, property } = processName(name, root, current);
    for (const ctx of contexts) {
      const resolved = resolveProperty(property, root, ctx);
      if (resolved === undefined) {
        fail++;
        continue;
      }
      for (const val of _asArray(value)) {
        const done = typeof val === "object" ? dig(val, root, ctx) : processValue(val, root, ctx);
        good += done.good;
        fail += done.fail;

        if (done.body === undefined) continue;
        if (done.fail > 0 && done.good === 0) continue;

        append(body, resolved, done.body);
        // a resolved dynamic name counts as a success only when the property is output
        if (typeof property !== "string") good++;
      }
    }
  }

  return { body, good, fail };
}

module.exports = dig;
