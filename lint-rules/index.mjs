import noDirectSessionReadInActions from "./no-direct-session-read-in-actions.mjs";
import noChildProcessInModules from "./no-child-process-in-modules.mjs";
import noComments from "./no-comments.mjs";
import noDynamicSqlRaw from "./no-dynamic-sql-raw.mjs";
import noIntegrationModuleMock from "./no-integration-module-mock.mjs";
import noRawTestClient from "./no-raw-test-client.mjs";
import playerDomainTerm from "./player-domain-term.mjs";
import roundTableWrites from "./round-table-writes.mjs";
import serverEntryGuard from "./server-entry-guard.mjs";
import useServerOnlyInActions from "./use-server-only-in-actions.mjs";

const plugin = {
  meta: { name: "local" },
  rules: {
    "no-child-process-in-modules": noChildProcessInModules,
    "no-comments": noComments,
    "no-direct-session-read-in-actions": noDirectSessionReadInActions,
    "no-dynamic-sql-raw": noDynamicSqlRaw,
    "no-integration-module-mock": noIntegrationModuleMock,
    "no-raw-test-client": noRawTestClient,
    "player-domain-term": playerDomainTerm,
    "round-table-writes": roundTableWrites,
    "server-entry-guard": serverEntryGuard,
    "use-server-only-in-actions": useServerOnlyInActions,
  },
};

export default plugin;
