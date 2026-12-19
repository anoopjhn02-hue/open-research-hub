"""Synthetic release checks without a published package, login or staging directory."""

import base64
import hashlib
import io
import tarfile

import pytest

from verify_npm import inspect_tar, verify_readme


def pack(entries):
    buffer = io.BytesIO()
    files = []
    with tarfile.open(fileobj=buffer, mode="w:gz") as archive:
        for name, data in entries:
            item = tarfile.TarInfo("package/" + name)
            if data is None:
                item.type = tarfile.SYMTYPE
                item.linkname = "LICENSE"
            else:
                item.size = len(data)
            archive.addfile(item, io.BytesIO(data or b""))
            files.append({"path": name, "size": item.size})
    blob = buffer.getvalue()
    integrity = base64.b64encode(hashlib.sha512(blob).digest()).decode()
    return blob, {"integrity": "sha512-" + integrity, "files": files}


def test_checksum_and_inventory():
    expected = {"LICENSE": b"MIT"}
    blob, receipt = pack(expected.items())
    inspect_tar(blob, receipt, expected)
    with pytest.raises(ValueError, match="integrity"):
        inspect_tar(blob + b"tamper", receipt, expected)
    receipt["files"].clear()
    with pytest.raises(ValueError, match="inventory"):
        inspect_tar(blob, receipt, expected)


@pytest.mark.parametrize("entries", [
    [],
    [("LICENSE", b"MIT"), ("LICENSE", b"MIT")],
    [("LICENSE", None)],
    [("../LICENSE", b"MIT")],
    [("LICENSE", b"MIT"), (".npmrc", b"")],
    [("LICENSE", b"changed")],
])
def test_reject_bad_members(entries):
    with pytest.raises(ValueError):
        inspect_tar(*pack(entries), {"LICENSE": b"MIT"})


def test_reject_secret_even_if_tracked():
    entries = [("LICENSE", b"-----BEGIN " + b"PRIVATE KEY-----")]
    with pytest.raises(ValueError, match="secret"):
        inspect_tar(*pack(entries), dict(entries))


def test_reject_reintroduced_abstract():
    path = "docs/topics/example/latest.json"
    with pytest.raises(ValueError, match="content mismatch"):
        inspect_tar(*pack([(path, b'{"abstract":"synthetic"}')]), {path: b'{"abstract":""}'})


def test_reject_unannounced_metadata_edition():
    data = b"# Example\nOriginal\n"
    with pytest.raises(ValueError, match="notice"):
        verify_readme(data, data, "0.21.0")
