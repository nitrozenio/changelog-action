// Composite-action entrypoint. Deliberately dependency-free (uses Node 20's built-in
// fetch) so the action needs no npm install / ncc bundling step — just Node itself,
// which every GitHub-hosted runner already ships. Logic lives in lib.js so it's
// unit-testable without touching process.env / process.exit / the filesystem.
const fs = require('fs');
const { publish } = require('./lib');

function setOutput(name, value) {
  const outputFile = process.env.GITHUB_OUTPUT;
  if (!outputFile) return;
  fs.appendFileSync(outputFile, `${name}<<__NITROZEN_EOF__\n${value}\n__NITROZEN_EOF__\n`);
}

publish(process.env, fetch)
  .then((outputs) => {
    console.log(`Published entry #${outputs['entry-id']}`);
    for (const [name, value] of Object.entries(outputs)) {
      setOutput(name, value);
    }
  })
  .catch((err) => {
    console.error(`::error::${err.message}`);
    process.exit(1);
  });
