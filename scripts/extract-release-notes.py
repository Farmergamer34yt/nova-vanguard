#!/usr/bin/env python3
"""
Extracts clean, rich per-version GitHub Release Notes from CHANGELOG.md,
including a "What Changed Since Previous Version" diff link and a Native Installers table.
Usage: python3 scripts/extract-release-notes.py v8.2.1 [repo_slug]
"""
import re
import sys
import pathlib

def main():
    raw_tag = sys.argv[1] if len(sys.argv) > 1 else "v8.2.1"
    repo = sys.argv[2] if len(sys.argv) > 2 else "Farmergamer34yt/nova-vanguard"
    ver = raw_tag.lstrip("vV")

    root = pathlib.Path(__file__).resolve().parent.parent
    changelog = (root / "CHANGELOG.md").read_text(encoding="utf-8")

    # Parse all ## [X.Y.Z] sections in order
    pattern = re.compile(r"^## \[([^\]]+)\]([^\n]*)\n(.*?)(?=^## \[|\Z)", re.M | re.S)
    sections = []
    for m in pattern.finditer(changelog):
        sections.append((m.group(1).strip(), m.group(2).strip(), m.group(3).strip()))

    match_idx = None
    for idx, (s_ver, _, _) in enumerate(sections):
        if s_ver == ver:
            match_idx = idx
            break

    lines = []
    lines.append(f"# ✦ Nova Vanguard `v{ver}`")
    lines.append("")

    if match_idx is not None:
        s_ver, s_meta, s_body = sections[match_idx]
        prev_ver = sections[match_idx + 1][0] if match_idx + 1 < len(sections) else None
        if prev_ver:
            lines.append(f"### What Changed Since `v{prev_ver}`")
        else:
            lines.append("### What's Included")
        lines.append("")
        lines.append(s_body)
        lines.append("")
        if prev_ver:
            lines.append(f"**Full Code Diff:** [`v{prev_ver}...v{ver}`](https://github.com/{repo}/compare/v{prev_ver}...v{ver})")
            lines.append("")
    else:
        lines.append(f"Cross-platform native release for **Nova Vanguard `v{ver}`**.")
        lines.append("")

    lines.extend([
        "---",
        "### Native Installers & Downloads",
        "| Platform | Recommended Installer | Portable / Auto-Update Archive |",
        "| :--- | :--- | :--- |",
        f"| **macOS** *(Apple Silicon & Intel)* | `NovaVanguard-{ver}-macOS-Installer.dmg` *(drag to Applications)* | `NovaVanguard-macOS.zip` |",
        f"| **Windows 10 / 11** *(x64)* | `NovaVanguard-{ver}-Windows-x64-Setup.exe` *(Setup Wizard)* | `NovaVanguard-Windows-x64.zip` |",
        f"| **Linux** *(Ubuntu / Debian / Fedora / Arch)* | `nova-vanguard_{ver}_amd64.deb` (`sudo apt install ./nova-vanguard_{ver}_amd64.deb`) | `NovaVanguard-Linux-x64.tar.gz` *(includes `install.sh`)* |",
        "",
        f"📖 **Live Docs & Interactive Power-Up Lab:** https://{repo.split('/')[0].lower()}.github.io/{repo.split('/')[1]}/"
    ])

    sys.stdout.write("\n".join(lines) + "\n")

if __name__ == "__main__":
    main()
