# @indigo-lab/jx

[English](README.md)

JX は、ミニマリストのための JSON → JSON 変換仕様およびツールセットです。

## インストール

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
// → 変換結果のオブジェクト、または null
```

---

## 例

次のようなアドホックな JSON を

```json
{ "name": "Alice", "son": ["Bob", "Dave"], "daughter": "Carol" }
```

FOAF ベースの JSON-LD に変換するマッピングは以下のように書けます。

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

出力:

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

通常の JSON と異なる点は主に以下の 2 点です（キー名の補間については Feature 4 を参照）。

1. JSON String に含まれる `{~}` ブロックはソース JSON の値で置き換えられます
2. JSON Object のキーに `{~}` ブロックが含まれる場合、解決された値に対してイテレーションが行われます

---

## 仕様

### コンテキスト

jx 変換には **コンテキスト** という概念があります。
変換開始時のコンテキストはソース JSON のルートオブジェクトです。
キーの `{~}` ブロックによってコンテキストが切り替わりながら、テンプレートが再帰的に処理されます。

ポインタ式はいずれも次の 2 つの起点から解決されます。

| 起点     | 意味                                                   |
| -------- | ------------------------------------------------------ |
| **head** | ソース JSON のルート（変換中に変わらない）             |
| **tail** | 現在のコンテキスト（イテレーションのたびに切り替わる） |

---

### Feature 1: イテレーション（キーの `{~}` ブロック）

```
"<property>{<pointer>[<filter>]...}": <value-or-template>
```

キーに `{...}` ブロックを付けると、ポインタを解決してイテレーションを行います。

| ポインタ     | 解決元                         |
| ------------ | ------------------------------ |
| `{.}`        | tail 自身                      |
| `{/}`        | head（ルート）自身             |
| `{relKey}`   | tail の `relKey` プロパティ    |
| `{/absPath}` | head を起点とする JSON Pointer |

解決結果が配列のとき、各要素を順にコンテキストとして `<value-or-template>` を処理します。
解決結果が配列以外のとき、その値を単一のコンテキストとして処理します。

同じ `<property>` に複数の `{~}` キーが存在すると、結果は配列に集積されます（上記の例の `knows` を参照）。
集積される結果がソース JSON 由来の配列の場合は、キーの順番によらず 1 段だけ平らにして連結されます。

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

#### フィルタ

ポインタの直後に `[condition]` を付けると、解決された配列をフィルタできます。
複数のフィルタを連結することも可能です。

```
"<property>{<pointer>[<cond1>][<cond2>]...}": ...
```

| フィルタ        | 意味                        |
| --------------- | --------------------------- |
| `[prop]`        | `prop` が存在する要素のみ   |
| `[!prop]`       | `prop` が存在しない要素のみ |
| `[prop=value]`  | `prop === value` の要素のみ |
| `[prop!=value]` | `prop !== value` の要素のみ |
| `[prop>value]`  | `prop > value` の要素のみ   |
| `[prop<value]`  | `prop < value` の要素のみ   |
| `[prop>=value]` | `prop >= value` の要素のみ  |
| `[prop<=value]` | `prop <= value` の要素のみ  |
| `[c1\|c2\|...]` | 条件 `c1`, `c2`, ... のいずれかひとつ以上を満たす要素のみ（OR） |

`value` は数値・`true`/`false`・`null`、またはシングルクォート文字列で記述します。
大小比較（`>` `<` `>=` `<=`）に使えるのは数値と文字列だけです。

例:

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

条件を `|` で区切ると OR、フィルタを連結すると AND になります。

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

- `!` は直後の条件だけにかかります。`[!a|b]` は「`a` が存在しない、または `b` が存在する」です。
- `|` の前後に空白を入れないでください。空白はキー名の一部として扱われるため、`[a | b]` は `"a "` と `" b"` というキーを探します。
- `|` を含むキー名はフィルタの条件から参照できません。シングルクォート文字列の中の `|` は通常の文字です。

`{.}` をポインタに使うと tail 自身をフィルタ対象にできます。
これを使うと、コンテキストが条件を満たす場合だけプロパティを出力する、という条件付き出力が表現できます。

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

### Feature 2: 値の補間（値の `{~}` ブロック）

JSON String 値に含まれる `{...}` ブロックはポインタとして解決されます。

| 式           | 解決先                         |
| ------------ | ------------------------------ |
| `{.}`        | tail（現在のコンテキスト）     |
| `{/}`        | head（ルート）                 |
| `{relKey}`   | tail の `relKey` プロパティ    |
| `{/absPath}` | head を起点とする JSON Pointer |

**型保持**: ブロックが文字列全体を占める場合（`"{size}"` など）、
元の型（数値・真偽値・オブジェクト・配列）を保持したまま置換されます。

**文字列結合**: ブロックが文字列の一部にすぎない場合（`"Hello, {name}!"` など）、
すべてのセグメントを文字列として結合します。
このとき `null` は空文字列に、Object は `[object Object]` になるため、文字列・数値・真偽値を使ってください。

**エスケープ**: 値の中に `{` や `}` をそのまま書くには `\{` `\}` とします（JSON のソース上では `"\\{"` `"\\}"`）。
このエスケープはキーでは使えないため、キーに `{` という文字を含めることはできません。

`{/absPath}` を使うと、イテレーション中でも head（ルート）のプロパティを参照できます。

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

### Feature 3: トリミング

ポインタが解決できなかった場合（ソース JSON に該当キーが存在しない場合）、
そのプロパティは出力から **除去** されます。
ネストした Object についても、内部のすべての解決が失敗した場合は除去されます。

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

`ssid` はソース JSON に存在しないため `identifier` ごと除去されます。

トップレベルの全プロパティが解決に失敗した場合、`jx()` は `null` を返します。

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

### Feature 4: 動的なプロパティ名（キー名の補間）

キーに含まれる `{~}` ブロックで、プロパティ名そのものをソース JSON の値から組み立てられます。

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

キーの末尾が `{~}` ブロックで、その前に何らかの文字列やブロックがある場合、末尾のブロックはイテレーション（Feature 1）です。
それ以外のブロックはすべて名前の補間として扱われます。

| キー         | プロパティ名       | イテレーション |
| ------------ | ------------------ | -------------- |
| `knows{son}` | `knows`            | `{son}`        |
| `{p}`        | `p` の値           | なし           |
| `{p}@ja`     | `p` の値 + `@ja`   | なし           |
| `{p}{items}` | `p` の値           | `{items}`      |
| `ex:{p}`     | `ex:`              | `{p}`          |
| `ex:{p}{.}`  | `ex:` + `p` の値   | `{.}`          |

`ex:{p}` は名前の補間には **なりません**。ブロックで終わる名前を組み立てるには、`ex:{p}{.}` のように末尾に `{.}` を付けます。

名前のブロックは、イテレーション後のコンテキスト（各要素）を tail として解決されます。
同じ名前になったプロパティは配列に集積されます。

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

名前に使える値は文字列・数値・真偽値です（数値と真偽値は文字列化されます）。
解決できない場合や、値が `null`・Object・配列の場合、そのプロパティは出力から除去されます（Feature 3）。
フィルタは名前のブロックには書けません。

---

### テンプレート中の配列と `null`

テンプレートのプロパティの値が配列のとき、各要素を順に処理し、結果をそのプロパティに集積します。
そのため、結果が 1 つだけの配列は単一の値として出力され、値が `[]` や `null` のプロパティは出力されません。
配列の中の配列は、配列のまま出力されます。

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
