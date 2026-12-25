const { test } = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const path = require("node:path");

const root = path.join(__dirname, "..");
const run = (...args) =>
  spawnSync(process.execPath, ["bin/cli.js", ...args], { cwd: root, encoding: "utf8" });

test("cli prints the transformed JSON", () => {
  const { status, stdout, stderr } = run("sample/person.jx.json", "sample/person.json");
  assert.equal(stderr, "");
  assert.equal(status, 0);
  assert.deepEqual(JSON.parse(stdout), {
    "@context": { "@vocab": "http://xmlns.com/foaf/0.1/" },
    "@type": "Person",
    name: "Alice",
    knows: [
      { "@type": "Person", name: "Bob" },
      { "@type": "Person", name: "Dave" },
      { "@type": "Person", name: "Carol" },
    ],
  });
});

test("cli reports errors to stderr with exit code 1", () => {
  for (const [args, message] of [
    [[], /^usage: jx/],
    [["sample/syntaxerror.jx.json", "sample/person.json"], /^SyntaxError while parsing/],
    [["sample/person.jx.json", "sample/no-such-file.json"], /ENOENT/],
  ]) {
    const { status, stdout, stderr } = run(...args);
    assert.equal(status, 1);
    assert.equal(stdout, "");
    assert.match(stderr, message);
  }
});
