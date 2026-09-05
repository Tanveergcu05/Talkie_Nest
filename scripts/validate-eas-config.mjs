#!/usr/bin/env node
/** Back-compat alias — EAS-only subset of Phase 8 mobile validation. */
import { runMobileReleaseCli } from './mobileReleaseRules.mjs';

process.exit(runMobileReleaseCli({ easOnly: true }));
