import unittest
from unittest.mock import Mock, patch

from check_release import check, main


class ReleaseTests(unittest.TestCase):
    def test_evidence(self):
        row = dict(id="sample", commit="a"*40, release="v1.0.0", run="123")
        tag = dict(sha=row["commit"])
        run = dict(id=123, path=".github/workflows/ci.yml", repository=dict(full_name="huru-io/sample"),
                   head_sha=row["commit"], conclusion="success", status="completed")
        get = Mock(side_effect=[tag, run])
        check(row, get)
        self.assertEqual(get.call_args_list[0].args, (
            "https://api.github.com/repos/huru-io/sample/commits/refs/tags/v1.0.0",
        ))
        unrelated = dict(run, path=".github/workflows/leak-gate.yml")
        missing = run.copy()
        del missing["path"]
        for invalid in (unrelated, missing):
            with self.subTest(run=invalid), self.assertRaisesRegex(ValueError, "Lean CI"):
                check(row, Mock(side_effect=[tag, invalid]))
        for stale, build in [(dict(sha="b"*40), run), (tag, dict(run, head_sha="b"*40)),
                             (tag, dict(run, conclusion="failure")), (tag, dict(run, id=124)),
                             (tag, dict(run, repository=dict(full_name="other/sample"))),
                             (tag, dict(run, status="in_progress"))]:
            with self.subTest(tag=stale, run=build), self.assertRaises(ValueError):
                check(row, Mock(side_effect=[stale, build]))

    def test_draft_stays_offline(self):
        draft = dict(id="secret", title="Draft", summary="Hidden", status="draft", approved=False)
        with patch("check_release.check") as probe:
            main(dict(version=1, components=[draft]))
            probe.assert_not_called()
