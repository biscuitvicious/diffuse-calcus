#!/usr/bin/env node
/** Executable entry point for calcus. */

import { main } from "./src/cli.ts";

process.exitCode = main();
