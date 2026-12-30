# Security

Please report vulnerabilities privately with **Security → Report a vulnerability** on this repository's GitHub page, not in a
public issue. Fixes are made for the latest version only.

The most sensitive part is the local web server in `src/Viewer.cs`. It should only accept connections from the player's own
computer, and only serve the viewer and the exported cities. Problems in how the viewer handles a malicious map file also count.
