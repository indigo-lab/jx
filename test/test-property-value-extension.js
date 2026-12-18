const { test } = require("node:test");
const assert = require("node:assert/strict");
const { parse } = require("../lib/property-value-extension.js");

test("test property-value-extension", () => {
  // SingleBlock
  assert.deepEqual(parse("{.}"), { pointer: "." });
  assert.deepEqual(parse("{/}"), { pointer: "/" });
  assert.deepEqual(parse("{age}"), { pointer: "age" });
  assert.deepEqual(parse("{/age}"), { pointer: "/age" });

  // AttributeValueTemplate n=0
  assert.deepEqual(parse("hoge"), ["hoge"]);

  // AttributeValueTemplate n=1
  assert.deepEqual(parse("hoge{.}"), ["hoge", { pointer: "." }]);
  assert.deepEqual(parse("{.}hoge"), [{ pointer: "." }, "hoge"]);
  assert.deepEqual(parse("hoge{.}puyo"), ["hoge", { pointer: "." }, "puyo"]);
  assert.deepEqual(parse("hoge{/}"), ["hoge", { pointer: "/" }]);
  assert.deepEqual(parse("{/}hoge"), [{ pointer: "/" }, "hoge"]);
  assert.deepEqual(parse("hoge{/}puyo"), ["hoge", { pointer: "/" }, "puyo"]);
  assert.deepEqual(parse("hoge{age}"), ["hoge", { pointer: "age" }]);
  assert.deepEqual(parse("{age}hoge"), [{ pointer: "age" }, "hoge"]);
  assert.deepEqual(parse("hoge{age}puyo"), ["hoge", { pointer: "age" }, "puyo"]);
  assert.deepEqual(parse("hoge{/age}"), ["hoge", { pointer: "/age" }]);
  assert.deepEqual(parse("{/age}hoge"), [{ pointer: "/age" }, "hoge"]);
  assert.deepEqual(parse("hoge{/age}puyo"), ["hoge", { pointer: "/age" }, "puyo"]);

  // AttributeValueTemplate n=2
  assert.deepEqual(parse("a{b}c{d}e"), ["a", { pointer: "b" }, "c", { pointer: "d" }, "e"]);
  assert.deepEqual(parse("a{b}c{d}"), ["a", { pointer: "b" }, "c", { pointer: "d" }]);
  assert.deepEqual(parse("a{b}{d}e"), ["a", { pointer: "b" }, { pointer: "d" }, "e"]);
  assert.deepEqual(parse("a{b}{d}"), ["a", { pointer: "b" }, { pointer: "d" }]);
  assert.deepEqual(parse("{b}c{d}e"), [{ pointer: "b" }, "c", { pointer: "d" }, "e"]);
  assert.deepEqual(parse("{b}c{d}"), [{ pointer: "b" }, "c", { pointer: "d" }]);
  assert.deepEqual(parse("{b}{d}e"), [{ pointer: "b" }, { pointer: "d" }, "e"]);
  assert.deepEqual(parse("{b}{d}"), [{ pointer: "b" }, { pointer: "d" }]);

  // Escaped brace
  assert.deepEqual(parse("\\{a{b}c{d}e"), ["{a", { pointer: "b" }, "c", { pointer: "d" }, "e"]);
  assert.deepEqual(parse("a{b}\\{c{d}e"), ["a", { pointer: "b" }, "{c", { pointer: "d" }, "e"]);
  assert.deepEqual(parse("a{b}c{d}e\\{"), ["a", { pointer: "b" }, "c", { pointer: "d" }, "e{"]);
  assert.deepEqual(parse("\\}a{b}c{d}e"), ["}a", { pointer: "b" }, "c", { pointer: "d" }, "e"]);
  assert.deepEqual(parse("a{b}\\}c{d}e"), ["a", { pointer: "b" }, "}c", { pointer: "d" }, "e"]);
  assert.deepEqual(parse("a{b}c{d}e\\}"), ["a", { pointer: "b" }, "c", { pointer: "d" }, "e}"]);

  // Syntax error
  assert.throws(() => parse("{}"));
  assert.throws(() => parse("}"));
  assert.throws(() => parse("{"));
  assert.throws(() => parse("{."));
  assert.throws(() => parse(".}"));
  assert.throws(() => parse("{."));

});
