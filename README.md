# @indigo-lab/jx

日本語版の README は [README.ja.md](README.ja.md) をご覧ください。

JX is a JSON-to-JSON transformation spec and a set of tools for minimalists.

## Installation

```bash
npm install @indigo-lab/jx
```

## CLI

```bash
jx <template.json> <data.json>
```

## API

```js
const jx = require("@indigo-lab/jx");

const result = jx(template, source);
// → the transformed object, or null
```

---

## Example

Suppose you have an ad hoc JSON document like this:

```json
{ "name": "Alice", "son": ["Bob", "Dave"], "daughter": "Carol" }
```

A mapping that transforms it into FOAF-based JSON-LD can be written as follows:

```json
{
  "@context": { "@vocab": "http://xmlns.com/foaf/0.1/" },
  "@type": "Person",
  "name": "{name}",
  "knows{son}": {
    "@type": "Person",
    "name": "{.}"
  },
  "knows{daughter}": {
    "@type": "Person",
    "name": "{.}"
  }
}
```

Output:

```json
{
  "@context": { "@vocab": "http://xmlns.com/foaf/0.1/" },
  "@type": "Person",
  "name": "Alice",
  "knows": [
    { "@type": "Person", "name": "Bob" },
    { "@type": "Person", "name": "Dave" },
    { "@type": "Person", "name": "Carol" }
  ]
}
```

There are two main differences from ordinary JSON (see Feature 4 for key name interpolation):

1. A `{~}` block in a JSON String is replaced with a value from the source JSON
2. A `{~}` block in a JSON Object key iterates over the resolved value

---

## Specification

### Context

A jx transformation has the notion of a **context**.
When the transformation starts, the context is the root object of the source JSON.
The template is processed recursively, with `{~}` blocks in keys switching the context along the way.

Every pointer expression is resolved from one of two starting points:

| Starting point | Meaning                                                             |
| -------------- | ------------------------------------------------------------------- |
| **head**       | The root of the source JSON (never changes during a transformation) |
| **tail**       | The current context (switches on every iteration)                   |

---

### Feature 1: Iteration (`{~}` blocks in keys)

```
"<property>{<pointer>[<filter>]...}": <value-or-template>
```

Adding a `{...}` block to a key resolves the pointer and iterates over the result.

| Pointer      | Resolved from                       |
| ------------ | ----------------------------------- |
| `{.}`        | tail itself                         |
| `{/}`        | head (the root) itself              |
| `{relKey}`   | The `relKey` property of tail       |
| `{/absPath}` | A JSON Pointer starting from head   |

If the result is an array, `<value-or-template>` is processed with each element in turn as the context.
If the result is not an array, it is processed with that value as the single context.

When several `{~}` keys share the same `<property>`, their results are accumulated into an array (see `knows` in the example above).
If a result being accumulated is itself an array from the source JSON, it is flattened by one level, regardless of the order of the keys.

```json
{ "name": "Alice", "tags": ["p", "q"] }
```

```json
{
  "label{name}": "{.}",
  "label": "{tags}"
}
```

```json
{ "label": ["Alice", "p", "q"] }
```

#### Filters

Put `[condition]` right after the pointer to filter the resolved array.
You can also chain multiple filters.

```
"<property>{<pointer>[<cond1>][<cond2>]...}": ...
```

| Filter          | Meaning                                    |
| --------------- | ------------------------------------------ |
| `[prop]`        | Only elements where `prop` exists          |
| `[!prop]`       | Only elements where `prop` does not exist  |
| `[prop=value]`  | Only elements where `prop === value`       |
| `[prop!=value]` | Only elements where `prop !== value`       |
| `[prop>value]`  | Only elements where `prop > value`         |
| `[prop<value]`  | Only elements where `prop < value`         |
| `[prop>=value]` | Only elements where `prop >= value`        |
| `[prop<=value]` | Only elements where `prop <= value`        |
| `[c1\|c2\|...]` | Only elements that satisfy at least one of the conditions `c1`, `c2`, ... (OR) |

`value` is a number, `true`/`false`, `null`, or a single-quoted string.
Only numbers and strings can be used with the ordering comparisons (`>` `<` `>=` `<=`).

Example:

```json
{
  "children": [
    { "name": "John", "gender": "M", "age": 13 },
    { "name": "Alice", "gender": "F", "age": 9 },
    { "name": "Bob" }
  ]
}
```

```json
{
  "son{children[gender='M']}": { "name": "{name}" },
  "daughter{children[gender='F']}": { "name": "{name}" },
  "teen{children[age>12]}": { "name": "{name}" },
  "unknown{children[!gender]}": { "name": "{name}" }
}
```

```json
{
  "son": { "name": "John" },
  "daughter": { "name": "Alice" },
  "teen": { "name": "John" },
  "unknown": { "name": "Bob" }
}
```

Separating conditions with `|` means OR; chaining filters means AND.

```json
{
  "people": [
    { "name": "Ann", "age": 13, "email": "ann@example.org" },
    { "name": "Bob", "age": 40, "phone": "000", "retired": true },
    { "name": "Cat", "age": 70, "phone": "111" }
  ]
}
```

```json
{
  "minorOrSenior{people[age<20|age>=65]}": "{name}",
  "contact{people[email|phone][!retired]}": "{name}"
}
```

```json
{
  "minorOrSenior": ["Ann", "Cat"],
  "contact": ["Ann", "Cat"]
}
```

- `!` applies only to the condition immediately after it. `[!a|b]` means "`a` does not exist, or `b` exists".
- Do not put spaces around `|`. Spaces are treated as part of the key name, so `[a | b]` looks for the keys `"a "` and `" b"`.
- Key names containing `|` cannot be referenced in filter conditions. Inside a single-quoted string, `|` is an ordinary character.

Using `{.}` as the pointer lets you filter tail itself.
This makes conditional output possible: a property is output only when the context satisfies the condition.

```json
{ "public": true, "name": "Alice" }
```

```json
{
  "name": "{name}",
  "accessRights{.[public=true]}": {
    "@id": "http://publications.europa.eu/resource/authority/access-right/PUBLIC"
  }
}
```

```json
{
  "name": "Alice",
  "accessRights": {
    "@id": "http://publications.europa.eu/resource/authority/access-right/PUBLIC"
  }
}
```

---

### Feature 2: Value interpolation (`{~}` blocks in values)

A `{...}` block in a JSON String value is resolved as a pointer.

| Expression   | Resolves to                         |
| ------------ | ----------------------------------- |
| `{.}`        | tail (the current context)          |
| `{/}`        | head (the root)                     |
| `{relKey}`   | The `relKey` property of tail       |
| `{/absPath}` | A JSON Pointer starting from head   |

**Type preservation**: When a block makes up the entire string (e.g. `"{size}"`),
it is replaced with the value in its original type (number, boolean, object, or array).

**String concatenation**: When a block is only part of the string (e.g. `"Hello, {name}!"`),
all segments are concatenated as strings.
In this case `null` becomes an empty string and an Object becomes `[object Object]`, so use values that are strings, numbers, or booleans.

**Escaping**: To write a literal `{` or `}` in a value, use `\{` or `\}` (`"\\{"` and `"\\}"` in JSON source).
This escape is not available in keys, so a key cannot contain a literal `{`.

With `{/absPath}`, you can refer to properties of head (the root) even during an iteration.

```json
{ "name": "data", "files": [{ "name": "README.md", "size": 2179 }] }
```

```json
{
  "@id": "https://example.org/{/name}",
  "distribution{/files}": {
    "@id": "https://example.org/{/name}/{name}",
    "size": "{size}"
  }
}
```

```json
{
  "@id": "https://example.org/data",
  "distribution": {
    "@id": "https://example.org/data/README.md",
    "size": 2179
  }
}
```

---

### Feature 3: Trimming

When a pointer cannot be resolved (the key does not exist in the source JSON),
the property is **removed** from the output.
A nested Object is also removed if every resolution inside it fails.

```json
{ "name": "John" }
```

```json
{
  "name": "{name}",
  "identifier": { "type": "SSID", "id": "{ssid}" }
}
```

```json
{ "name": "John" }
```

Since `ssid` does not exist in the source JSON, the whole `identifier` is removed.

If every top-level property fails to resolve, `jx()` returns `null`.

```json
{}
```

```json
{ "name": "{name}" }
```

```json
null
```

---

### Feature 4: Dynamic property names (key name interpolation)

With `{~}` blocks in a key, you can build the property name itself from values in the source JSON.

```json
{ "s": "dcat:Dataset", "p": "skos:closeMatch", "o": "sdo:Dataset" }
```

```json
{
  "@id": "{s}",
  "{p}": { "@id": "{o}" }
}
```

```json
{
  "@id": "dcat:Dataset",
  "skos:closeMatch": { "@id": "sdo:Dataset" }
}
```

If a key ends with a `{~}` block and is preceded by any text or block, that last block is an iteration (Feature 1).
All other blocks are treated as name interpolation.

| Key          | Property name           | Iteration |
| ------------ | ----------------------- | --------- |
| `knows{son}` | `knows`                 | `{son}`   |
| `{p}`        | value of `p`            | none      |
| `{p}@ja`     | value of `p` + `@ja`    | none      |
| `{p}{items}` | value of `p`            | `{items}` |
| `ex:{p}`     | `ex:`                   | `{p}`     |
| `ex:{p}{.}`  | `ex:` + value of `p`    | `{.}`     |

Note that `ex:{p}` is **not** name interpolation. To build a name that ends with a block, append `{.}`, as in `ex:{p}{.}`.

Blocks in the name are resolved with the context after iteration (each element) as tail.
Properties that end up with the same name are accumulated into an array.

```json
{
  "triples": [
    { "p": "name", "o": "Alice" },
    { "p": "knows", "o": "Bob" },
    { "p": "knows", "o": "Carol" }
  ]
}
```

```json
{ "{p}{triples}": "{o}" }
```

```json
{ "name": "Alice", "knows": ["Bob", "Carol"] }
```

Strings, numbers, and booleans can be used in names (numbers and booleans are converted to strings).
If a block cannot be resolved, or its value is `null`, an Object, or an array, the property is removed from the output (Feature 3).
Filters cannot be used in name blocks.

---

### Arrays and `null` in templates

When the value of a property in the template is an array, each element is processed in order and the results are accumulated under that property.
As a result, an array with only one result is output as a single value, and a property whose value is `[]` or `null` is not output.
An array inside an array is output as an array.

```json
{
  "single": ["A"],
  "multiple": ["A", null],
  "nested": [[1, 2], [3]],
  "nestedSingle": [[1, 2]],
  "empty": [],
  "nothing": null
}
```

```json
{
  "single": "A",
  "multiple": ["A", null],
  "nested": [[1, 2], [3]],
  "nestedSingle": [1, 2]
}
```
