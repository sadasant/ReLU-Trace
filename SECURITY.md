# Security Policy

## Scope

`relu-trace` is a zero-dependency runtime and run inspection API for hand-built ReLU state machines. Machine definitions and snapshots are treated as trusted local inputs; do not accept arbitrary untrusted definitions on a shared server without bounding tick limits and RAM bank sizes.

## Reporting a Vulnerability

If you discover a security issue in `relu-trace` or the hosted playground, please report it privately via GitHub Security Advisories on [sadasant/ReLU-Trace](https://github.com/sadasant/ReLU-Trace/security/advisories/new) instead of opening a public issue.

Include:

- A minimal reproduction (machine definition, snapshot, or browser host configuration)
- The affected version of `relu-trace` and Node/browser version
- The observed impact

We will acknowledge reports and coordinate a fix before public disclosure.
