#!/usr/bin/env python3
"""Locate the flyer image for a given show date."""
from __future__ import annotations

import re
from pathlib import Path

IMAGE_SUFFIXES = (".png", ".jpg", ".jpeg", ".webp")

_DATE_RE = re.compile(r"^\d{2}-\d{2}-\d{4}$")
_MMDD_RE = re.compile(r"(?<!\d)(\d{2}-\d{2})(?!\d)")


def _images(directory: Path) -> list[Path]:
    """Image files directly inside *directory* (files only, no dotfiles)."""
    found = []
    for entry in directory.iterdir():
        if not entry.is_file():
            continue
        if entry.name.startswith("."):
            continue
        if entry.suffix.lower() in IMAGE_SUFFIXES:
            found.append(entry)
    return sorted(found)


def find_flyer(root: Path, folder: str) -> Path:
    """Return the flyer image for the show date *folder* inside *root*."""
    if not _DATE_RE.match(folder):
        raise RuntimeError(
            f"Bad date '{folder}' — expected MM-DD-YYYY."
        )

    mm_dd = folder[:5]

    # 1. dated sub-folder
    dated_dir = root / folder
    if dated_dir.is_dir():
        images = _images(dated_dir)
        if len(images) == 1:
            return images[0]
        if len(images) > 1:
            # keep those whose name contains the full date or MM-DD
            narrowed = [
                p for p in images
                if folder in p.name or mm_dd in p.name
            ]
            if len(narrowed) == 1:
                return narrowed[0]
            names = ", ".join(p.name for p in images)
            raise RuntimeError(
                f"Found multiple flyers for {folder} in {dated_dir}: "
                f"{names}. Leave only one in that folder."
            )

    # 2. images directly in root whose name contains the date
    if root.is_dir():
        root_images = _images(root)
        matched = []
        for p in root_images:
            if re.search(rf"(?<!\d){folder}(?!\d)", p.name):
                matched.append(p)
            elif _MMDD_RE.search(p.name):
                # check that the MM-DD found equals our mm_dd
                for m in _MMDD_RE.finditer(p.name):
                    if m.group(1) == mm_dd:
                        matched.append(p)
                        break
        if len(matched) == 1:
            return matched[0]
        if len(matched) > 1:
            names = ", ".join(p.name for p in matched)
            raise RuntimeError(
                f"Found multiple flyers for {folder} in {root.name}: "
                f"{names}. Leave only one."
            )

    # 3. nothing found
    raise RuntimeError(
        f"I found no flyer for the {folder} show in {root.name}. "
        f"Save it in a folder named {folder} there."
    )
