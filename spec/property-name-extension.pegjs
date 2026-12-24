// Property name with block

{{
  // static name -> string, dynamic name -> Array<string | {pointer}>
  function toProperty(segments) {
    return segments.length === 1 && typeof segments[0] === "string" ? segments[0] : segments;
  }
}}

// A trailing block preceded by something is the iteration block.
// Every other block is interpolated into the property name.

Expression
  = segments:LeadingSegment+ tail:Block !. {
      return Object.assign({property:toProperty(segments)},tail);
    }
  / segments:Segment+ {
      return {property:toProperty(segments),pointer:".",filter:[]};
    }

LeadingSegment = !(Block !.) segment:Segment {return segment;}

Segment = NameBlock / Text

NameBlock = "{" pointer:Pointer "}" {return {pointer};}

Text = $[^{]+
  
Block = "{" pointer:Pointer filter:Filter* "}" {return {pointer,filter};}

Pointer = Absolute/ Relative / Root / Current

Root = "/"

Current = "."

Absolute = $("/" Relative)
  
Relative = $([^\/\.\{\}\[\]<>!=] [^\{\}\[\]<>!=]*)

Filter = "[" head:Condition tail:("|" @Condition)* "]" {
      return tail.length === 0 ? head : {op:"Or",conditions:[head,...tail]};
    }

// Relative pointer inside a filter, where "|" separates conditions
Key = $([^\/\.\{\}\[\]<>!=|] [^\{\}\[\]<>!=|]*)

Condition = Order / Equality / NotExist / Exist
  
Exist = pointer:Key {return {pointer,op:"Exist"};}

NotExist = "!" pointer:Key {return {pointer,op:"NotExist"};}

Order = pointer:Key op:("<=" / ">=" / "<" / ">") value:OrderableLiteral {return {pointer,op,value};}

Equality = pointer:Key op:("!=" / "=") value:Literal {return {pointer,op,value};}

OrderableLiteral "orderable literal (number or string)"
  = Number / Integer / String

Literal "literal"
  = String / True / False / Number / Integer / Null

True "true"
  = "true" {return true;}

False "false"
  = "false" {return false;}

Null "null"
  = "null" {return null;}

String "string"
  = "'" a:([^']*) "'" {return a.join("");}

Integer "integer"
  = _ "-"? [0-9]+ { return parseInt(text(), 10); }
  
Number "number"
  = _ "-"? [0-9]+"."[0-9]+ { return parseFloat(text(), 10); }

_ "whitespace"
  = [ \t\n\r]*
  
