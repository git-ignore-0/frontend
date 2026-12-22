import path from "node:path";
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";

export function unexpectedErrors(results, root) {
  const unexpected = [];
  for (const result of results) {
    for (const message of result.messages) {
      if (message.severity !== 2) continue;
      const file = path.relative(root, result.filePath).split(path.sep).join("/");
      unexpected.push(
        `${file}:${message.line ?? 0} ${message.ruleId ?? "parse"} ${message.message}`,
      );
    }
  }
  return unexpected;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL("../", import.meta.url));
  // lint-staged passes literal paths, including Next.js dynamic segments like [locale].
  const files = process.argv.slice(2);
  const eslint = new ESLint({ cwd: root, globInputPaths: files.length === 0 });
  const results = await eslint.lintFiles(files.length ? files : ["."]);
  const formatter = await eslint.loadFormatter("stylish");
  process.stdout.write(formatter.format(results));
  const errors = unexpectedErrors(results, root);
  if (errors.length) {
    console.error(`CI rejected ${errors.length} lint error(s).`);
    process.exitCode = 1;
  }
}
