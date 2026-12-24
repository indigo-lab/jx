const { test } = require("node:test");
const assert = require("node:assert/strict");
const { parse } = require("../lib/property-name-extension.js");

test("test property-name-extension", () => {
  // property name
  assert.deepEqual(parse("name"), { property: "name", pointer: ".", filter: [] });
  assert.deepEqual(parse("foaf:name"), { property: "foaf:name", pointer: ".", filter: [] });

  // property name and pointer
  assert.deepEqual(parse("name{/}"), { property: "name", pointer: "/", filter: [] });
  assert.deepEqual(parse("name{.}"), { property: "name", pointer: ".", filter: [] });
  assert.deepEqual(parse("name{children}"), { property: "name", pointer: "children", filter: [] });
  assert.deepEqual(parse("name{/children}"), { property: "name", pointer: "/children", filter: [] });
  assert.deepEqual(parse("name{path/to/children}"), {
    property: "name",
    pointer: "path/to/children",
    filter: [],
  });
  assert.deepEqual(parse("name{/path/to/children}"), {
    property: "name",
    pointer: "/path/to/children",
    filter: [],
  });

  // property name and pointer and single filter
  assert.deepEqual(parse("name{path/to/children[age]}"), {
    property: "name",
    pointer: "path/to/children",
    filter: [{ pointer: "age", op: "Exist" }],
  });
  assert.deepEqual(parse("name{path/to/children[!age]}"), {
    property: "name",
    pointer: "path/to/children",
    filter: [{ pointer: "age", op: "NotExist" }],
  });
  assert.deepEqual(parse("name{path/to/children[age=10]}"), {
    property: "name",
    pointer: "path/to/children",
    filter: [{ pointer: "age", op: "=", value: 10 }],
  });
  assert.deepEqual(parse("name{path/to/children[age!=10]}"), {
    property: "name",
    pointer: "path/to/children",
    filter: [{ pointer: "age", op: "!=", value: 10 }],
  });
  assert.deepEqual(parse("name{path/to/children[age>10]}"), {
    property: "name",
    pointer: "path/to/children",
    filter: [{ pointer: "age", op: ">", value: 10 }],
  });
  assert.deepEqual(parse("name{path/to/children[age<10]}"), {
    property: "name",
    pointer: "path/to/children",
    filter: [{ pointer: "age", op: "<", value: 10 }],
  });
  assert.deepEqual(parse("name{path/to/children[age>=10]}"), {
    property: "name",
    pointer: "path/to/children",
    filter: [{ pointer: "age", op: ">=", value: 10 }],
  });
  assert.deepEqual(parse("name{path/to/children[age<=10]}"), {
    property: "name",
    pointer: "path/to/children",
    filter: [{ pointer: "age", op: "<=", value: 10 }],
  });

  // property name and pointer and multi filters
  assert.deepEqual(parse("teen{path/to/children[age>=13][age<=19]}"), {
    property: "teen",
    pointer: "path/to/children",
    filter: [
      { pointer: "age", op: ">=", value: 13 },
      { pointer: "age", op: "<=", value: 19 },
    ],
  });

  // property name and pointer and OR filters
  assert.deepEqual(parse("x{list[a|!b|c=1|d>='p|q']}"), {
    property: "x",
    pointer: "list",
    filter: [
      {
        op: "Or",
        conditions: [
          { pointer: "a", op: "Exist" },
          { pointer: "b", op: "NotExist" },
          { pointer: "c", op: "=", value: 1 },
          { pointer: "d", op: ">=", value: "p|q" },
        ],
      },
    ],
  });
  assert.deepEqual(parse("x{list[a|b][c]}"), {
    property: "x",
    pointer: "list",
    filter: [
      {
        op: "Or",
        conditions: [
          { pointer: "a", op: "Exist" },
          { pointer: "b", op: "Exist" },
        ],
      },
      { pointer: "c", op: "Exist" },
    ],
  });
  // "|" is a separator only between conditions, and spaces belong to the key
  assert.deepEqual(parse("x{a|b[c='p|q']}"), {
    property: "x",
    pointer: "a|b",
    filter: [{ pointer: "c", op: "=", value: "p|q" }],
  });
  assert.deepEqual(parse("x{list[a | b]}").filter, [
    {
      op: "Or",
      conditions: [
        { pointer: "a ", op: "Exist" },
        { pointer: " b", op: "Exist" },
      ],
    },
  ]);

  // dynamic property name
  const p = { pointer: "p" };
  assert.deepEqual(parse("{p}"), { property: [p], pointer: ".", filter: [] });
  assert.deepEqual(parse("{.}"), { property: [{ pointer: "." }], pointer: ".", filter: [] });
  assert.deepEqual(parse("{/p}"), { property: [{ pointer: "/p" }], pointer: ".", filter: [] });
  assert.deepEqual(parse("{p}@ja"), { property: [p, "@ja"], pointer: ".", filter: [] });
  assert.deepEqual(parse("{p}{items}"), { property: [p], pointer: "items", filter: [] });
  assert.deepEqual(parse("ex:{p}"), { property: "ex:", pointer: "p", filter: [] });
  assert.deepEqual(parse("ex:{p}{.}"), { property: ["ex:", p], pointer: ".", filter: [] });
  assert.deepEqual(parse("{p}:{q}{.[o]}"), {
    property: [p, ":", { pointer: "q" }],
    pointer: ".",
    filter: [{ pointer: "o", op: "Exist" }],
  });

  // Syntax error
  assert.throws(() => parse(""));
  assert.throws(() => parse("{p[o]}"));
  assert.throws(() => parse("{p[o]}{.}"));
  assert.throws(() => parse("{p"));
  assert.throws(() => parse("x{list[a|]}"));
  assert.throws(() => parse("x{list[|a]}"));
  assert.throws(() => parse("x{list[a||b]}"));
  assert.throws(() => parse("x{list[a=1 | b=2]}"));
  assert.throws(() => parse("teen{children[age>true]}"));
  assert.throws(() => parse("teen{children[age>null]}"));
  assert.throws(() => parse("teen{children[age<true]}"));
  assert.throws(() => parse("teen{children[age<null]}"));
  assert.throws(() => parse("teen{children[age<=true]}"));
  assert.throws(() => parse("teen{children[age<=null]}"));
  assert.throws(() => parse("teen{children[age>=true]}"));
  assert.throws(() => parse("teen{children[age>=null]}"));
});
