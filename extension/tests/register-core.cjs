const Module = require("node:module");
const path = require("node:path");

const origResolve = Module._resolveFilename;
const coreEntry = path.resolve(__dirname, "../.test-dist/packages/core/src/index.js");

Module._resolveFilename = function (request, parent, isMain, options) {
  if (request === "@vaultr/core") {
    return coreEntry;
  }
  return origResolve.call(this, request, parent, isMain, options);
};
