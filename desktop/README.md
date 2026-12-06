# 5CIENCE Desktop (Windows x64)
Existing root index.html remains the source of truth. The build copies it into dist and forces shared student report URLs to the public website.
Prerequisites: Node.js 22, Rust stable MSVC, Visual Studio C++ Build Tools, WebView2.
Run npm install, npm run tauri -- dev, or npm run build from desktop/.
This is a preview: verify login, permissions, reports, clipboard, exports, external links and SMS before deploying. No native privileges or AI credentials are exposed. Existing CDN dependencies require network access. AI authentication, signed automatic updates and production signing are not yet implemented.
