import hashlib
import tarfile
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from audit import check_page, compare, HTML, CONF


class AuditTests(unittest.TestCase):
    def test_page(self):
        check_page(b"https://github.com/huru-io/example", {"example"})
        check_page(b'<a href="https://github.com/huru-io/math">Source</a>', set())
        for bad in (b"huru-io/math", b"huru-io/math-extra", b"Private preview", b"huru-io/secret", b"<script>", b"github_pat_fake"):
            with self.assertRaises(ValueError):
                check_page(bad, {"example"})

    def test_files(self):
        with TemporaryDirectory() as folder:
            ctx = Path(folder)
            entry = (tarfile.REGTYPE, "", hashlib.sha256(b"ok").digest())
            for name in ("index.html", "default.conf"):
                (ctx / name).write_bytes(b"ok")
            base = {"server": entry}
            image = {**base, HTML: entry, CONF: entry}
            compare(base, image, ctx)
            for bad in ({**image, "source.py": entry}, {**image, "server": None},
                        {**image, HTML: None}, base):
                with self.assertRaises(ValueError):
                    compare(base, bad, ctx)

    def test_base_binary(self):
        from io import BytesIO
        from audit import snapshot
        with TemporaryDirectory() as folder:
            path = Path(folder) / "image.tar"
            with tarfile.open(path, "w") as archive:
                data = b"github_pat_fake"
                item = tarfile.TarInfo("lib/example.so")
                item.size = len(data)
                archive.addfile(item, BytesIO(data))
            baseline = snapshot(path, set())
            self.assertEqual(snapshot(path, set(), baseline), baseline)
            with self.assertRaises(ValueError):
                snapshot(path, set(), {})
