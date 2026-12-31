#!/usr/bin/env python3
"""Locate the flyer image for a given show date."""
from __future__ import annotations

import random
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


def find_image(root: Path, name: str) -> Path:
    """Return an image directly inside *root* named *name*; the extension is optional."""
    name = str(name).strip()
    if (
        not name
        or name == "."
        or name == ".."
        or "/" in name
        or "\\" in name
        or any(ord(c) < 32 for c in name)
    ):
        raise RuntimeError(f"Bad image name '{name}'.")

    images = _images(root)

    # 1. exact filename match (case-insensitive)
    exact = [p for p in images if p.name.casefold() == name.casefold()]
    if len(exact) == 1:
        return exact[0]
    if len(exact) > 1:
        names = ", ".join(p.name for p in exact)
        raise RuntimeError(
            f"Found multiple images named {name} in {root.name}: {names}."
        )

    # 2. stem match (case-insensitive, extension optional)
    stem_matches = [p for p in images if p.stem.casefold() == name.casefold()]
    if len(stem_matches) == 1:
        return stem_matches[0]
    if len(stem_matches) > 1:
        names = ", ".join(p.name for p in stem_matches)
        raise RuntimeError(
            f"Found multiple images matching {name} in {root.name}: {names}."
        )

    raise RuntimeError(
        f"I couldn't find an image named {name} in {root.name}."
    )


def pick_image(root: Path, folder: str, choose=None) -> Path:
    """Return one image, chosen by chance, from the sub-folder *folder* of *root*."""
    folder = str(folder).strip()
    if (
        not folder
        or folder.startswith(".")
        or "/" in folder
        or "\\" in folder
        or any(ord(c) < 32 for c in folder)
    ):
        raise RuntimeError(f"Bad folder name '{folder}'.")

    matches = [
        p for p in root.iterdir()
        if p.name.casefold() == folder.casefold() and p.is_dir() and not p.is_symlink()
    ]
    if not matches:
        raise RuntimeError(f"I couldn't find a folder named {folder} in {root.name}.")

    images = _images(matches[0])
    if not images:
        raise RuntimeError(f"There are no pictures in the {matches[0].name} folder.")
    return (choose or random.choice)(images)
