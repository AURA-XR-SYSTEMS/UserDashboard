export const LOGO_SVG = `<svg viewBox="0 0 100 68" aria-hidden="true"><defs><clipPath id="mk-l"><circle cx="34" cy="34" r="34"/></clipPath><clipPath id="mk-r"><circle cx="66" cy="34" r="34"/></clipPath></defs><circle cx="66" cy="34" r="34" fill="var(--ac)"/><circle cx="34" cy="34" r="34" fill="currentColor"/><g clip-path="url(#mk-l)"><rect x="0" y="0" width="50" height="68" fill="var(--ac)" clip-path="url(#mk-r)"/></g></svg>`;

export const INSTALLER = {
  name: "AURA ENGINE 2.0 Beta",
  version: "2026.1024.1",
  platform: "Windows, 64-bit",
  url: "https://aura-maui.s3.us-east-1.amazonaws.com/releases/2026.1024.1/AuraEngine_Beta2_Setup_2026.1024.1.exe",
};

// The unsigned Mac test build (MP; Rohan, 2026-12-11: "only available to users with testing accounts", and admin
// accounts too). Shown only to those account types; the zip is in the public aura-maui bucket, so this hides the
// card, it does not protect the file. Values from MacPackageRelease.sh's output.
export const MAC_TEST_BUILD = {
  version: "2026.1210.1",
  buildId: "3121",
  minOs: "macOS 14 Sonoma or later, Apple silicon",
  sizeLabel: "575 MB",
  sha256: "573a632a2fb26c0ac8f975c2ffe5765537beb373eaebb1d6857bdc082afd7ca2",
  url: "https://aura-maui.s3.us-east-1.amazonaws.com/releases/mac-unsigned-testing/2026.1210.1/AURA-2026.1210.1-mac-UNSIGNED-testing.zip",
  accountTypes: ["testing", "admin"],
};

export const TUTORIALS = [
  ["fmgU1e72vbs", "Interface overview", "Main features and tools"],
  ["xZdkpPzD-DU", "Navigation", "WASD, Q/E, space bar and mouse"],
  ["m2bS_MVSN34", "Finding locations", "Single, smart and area search"],
  ["k0jhO5ceFic", "GIS maps", "GIS view, base maps and layers"],
  ["xXOxO8Nvpo8", "ArcGIS Online layers", "Copy a layer URL and import GIS data"],
  ["CkdtU_vQqAA", "Saved views", "Camera positions, layers and scene settings"],
  ["HnKhW3FiXl8", "Importing 3D models", "Place and move your own models"],
].map(([id, title, sub], i) => ({ id, title, sub, n: i + 1 }));
