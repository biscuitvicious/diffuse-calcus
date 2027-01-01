#!/usr/bin/env node
/**
 * @file Executable entry point for calcus.
 */

import { main } from "./src/cli.js";

process.exitCode = main();
