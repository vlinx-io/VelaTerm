"use strict";

const { downloadAndInstallBinary } = require("./install");

async function main() {
  if (process.env.VELA_SERVER_SKIP_DOWNLOAD === "1" || process.env.VELA_SERVER_SKIP_DOWNLOAD === "true") {
    return;
  }
  await downloadAndInstallBinary();
}

main().catch((err) => {
  process.stderr.write(`vela-server install: ${err && err.message ? err.message : String(err)}\n`);
  process.exit(1);
});
