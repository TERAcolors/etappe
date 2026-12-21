# Security Policy

## Reporting a vulnerability

Please **do not** open a public issue for security problems.

Instead, write to **etappe@teracolors.de** with:

- a description of the problem and its possible impact
- steps to reproduce it, if possible
- the affected file or feature

You'll get a reply within 7 days. Once the problem is confirmed, we'll work on a fix and credit you in the release notes if you wish.

## Scope

Of particular interest:

- the encryption of embedded trip data (AES-GCM with a PBKDF2-derived key)
- anything that could leak a user's location or trip data
- the service worker and offline cache
- cross-site scripting through place names, notes or imported data

## Supported versions

etappe is in early development; only the latest version on `main` (the live app on GitHub Pages) receives fixes.
