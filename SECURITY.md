# Security

OpenGebra is a static site without a server, accounts or tracking. Graphs are stored in the URL hash, which browsers do not send to servers.

Share links are untrusted input. Expressions are parsed into a syntax tree and compiled to closures, never with `eval()` or `new Function()`. Entry length, entry count, nesting and function size are limited. A link that runs code, injects HTML or freezes the tab is a vulnerability.

## Reporting

Please do not open a public issue. [Report it privately on GitHub](https://github.com/arturict/opengebra/security/advisories/new) with the link or input that triggers the problem.

Only the latest version, the one on the live site, gets fixes.
