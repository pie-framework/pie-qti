#!/usr/bin/env bun

import { run } from '../src/index.ts';

process.exitCode = await run();
