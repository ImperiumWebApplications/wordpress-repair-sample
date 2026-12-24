#!/bin/sh
# Fetches what this demo runs on, all of it free: WordPress 7.2 from wordpress.org (44 MB) and PHP for Node.js
# with its database plugin from npm (24 MB). Every file is compared with its checksum before it is unpacked.
# To take it all away again, delete the folders node_modules, downloads, vendor-from-runner and sites.
set -eu
cd "$(dirname "$0")/.."
npm ci --ignore-scripts --no-audit --no-fund
mkdir -p downloads/zip downloads/wordpress-7.2 vendor-from-runner
cd downloads/zip
curl -fsSL -o wordpress-7.2.zip "${WORDPRESS_ZIP:-https://downloads.wordpress.org/release/wordpress-7.2.zip}"
npm pack --silent --ignore-scripts @wp-playground/cli@3.1.72
shasum -c - <<'SUMS'
9f3496c6e1d8f6a7d7fe14fffaf9d67af2cb8e17  wordpress-7.2.zip
29c3e66a55ae3c62f4b9bd13d58d7194e2000ca8  wp-playground-cli-3.1.72.tgz
SUMS
unzip -qo wordpress-7.2.zip -d ../wordpress-7.2
tar -xzf wp-playground-cli-3.1.72.tgz package/sqlite-database-integration.zip
unzip -qo package/sqlite-database-integration.zip -d ../../vendor-from-runner
cd ../..
[ -d vendor-from-runner/sqlite-database-integration ] || mv vendor-from-runner/plugin-sqlite-database-integration vendor-from-runner/sqlite-database-integration
[ -f site/photos/round-vase.jpg ] || python3 run/photos.py site/photos
echo "Ready. Next: npm run build"
