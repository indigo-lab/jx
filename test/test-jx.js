const { test } = require("node:test");
const assert = require("node:assert/strict");
const jx = require("../jx.js");
const fs = require("fs");

test("test jx", async (t) => {
  for (const name of fs.readdirSync(`${__dirname}/standalone`)) {
    const { title, template, input, expected } = JSON.parse(
      fs.readFileSync(`${__dirname}/standalone/${name}`, "UTF-8"),
    );
    await t.test(title ?? name, () => {
      assert.deepEqual(jx(template, input), expected);
    });
  }
});
