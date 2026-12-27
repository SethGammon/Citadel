'use strict';

const { createAccounts } = require('./service');

// No provider runs on import or list. Only the explicit terminal handoff may
// request launch. Keep account mutations in the accounts CLI.
module.exports = Object.freeze({
  listAccounts: (projectRoot) => createAccounts().listAccounts(projectRoot),
  inspectAccounts: (projectRoot, options) => createAccounts().inspectAccounts(projectRoot, options),
  selectedAccount: (projectRoot, provider) => createAccounts().selectedAccount(projectRoot, provider),
  launchAccount: (projectRoot, provider, options) => createAccounts().launchAccount(projectRoot, provider, options),
});
