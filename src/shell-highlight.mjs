const pattern =
  /("[^"]*"|'[^']*'|\$[A-Za-z_]\w*|\b(?:curl|tar|export|nvm|fnm|install)\b|(?<=\s)-[A-Za-z][\w-]*|\b[A-Z][A-Z0-9_]*\b)/g;
const variablePattern = /\$[A-Za-z_]\w*/g;

function pushString(tokens, text) {
  const quote = text[0];
  const body = text.slice(1, -1);
  tokens.push({ text: quote, className: "string" });
  let last = 0;
  for (const match of body.matchAll(variablePattern)) {
    if (match.index > last)
      tokens.push({ text: body.slice(last, match.index), className: "string" });
    tokens.push({ text: match[0], className: "variable" });
    last = match.index + match[0].length;
  }
  if (last < body.length) tokens.push({ text: body.slice(last), className: "string" });
  tokens.push({ text: quote, className: "string" });
}

export function highlightShell(command) {
  return String(command)
    .split("\n")
    .map((line) => {
      const tokens = [];
      let last = 0;
      for (const match of line.matchAll(pattern)) {
        if (match.index > last)
          tokens.push({ text: line.slice(last, match.index), className: "plain" });
        const [text] = match;
        if (text.startsWith('"') || text.startsWith("'")) pushString(tokens, text);
        else
          tokens.push({
            text,
            className:
              text.startsWith("$") || /^[A-Z][A-Z0-9_]*$/.test(text)
                ? "variable"
                : text.startsWith("-")
                  ? "flag"
                  : "command",
          });
        last = match.index + text.length;
      }
      if (last < line.length) tokens.push({ text: line.slice(last), className: "plain" });
      return tokens;
    });
}
