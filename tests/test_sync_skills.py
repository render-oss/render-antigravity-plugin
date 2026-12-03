"""Exercise the importer against a disposable local upstream Git repository."""

from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest


class SkillSyncTest(unittest.TestCase):
    def test_update_and_recovery(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            upstream = root / "upstream"
            plugin = root / "plugin"
            upstream.mkdir()
            (plugin / "tools").mkdir(parents=True)
            tools = Path(__file__).resolve().parents[1] / "tools"
            for name in ["check-skills", "sync-skills"]:
                shutil.copy2(tools / name, plugin / "tools" / name)

            def git(*args):
                return subprocess.check_output(
                    ["git", "-C", upstream, *args], text=True
                ).strip()

            def commit():
                git("add", "-A")
                git("-c", "user.name=Test", "-c", "user.email=test@example.com",
                    "-c", "commit.gpgsign=false", "commit", "--quiet", "-m", "fixture")
                return git("rev-parse", "HEAD")

            def sync(*args, succeeds=True):
                result = subprocess.run(
                    [plugin / "tools/sync-skills", "--source", upstream, *args],
                    capture_output=True, text=True
                )
                self.assertEqual(result.returncode == 0, succeeds, result.stdout + result.stderr)

            git("init", "--quiet")
            (upstream / "LICENSE").write_text("Test-only license\n")
            skill = upstream / "skills/first"
            (skill / "references").mkdir(parents=True)
            instructions = "---\nname: first\ndescription: Test fixture.\n---\n[Guide](references/guide.md)\n"
            (skill / "SKILL.md").write_text(instructions)
            (skill / "references/guide.md").write_text("Guide\n")
            helper = skill / "run"
            helper.write_text("#!/bin/sh\nexit 0\n")
            helper.chmod(0o755)
            first = commit()
            sync(first)
            sync("--check")
            lock = plugin / "upstream-skills.lock"
            self.assertEqual(lock.read_text().strip(), first)
            self.assertTrue((plugin / "skills/first/run").stat().st_mode & 0o100)

            (upstream / "README.md").write_text("Unrelated upstream change\n")
            sync(commit())
            self.assertEqual(lock.read_text().strip(), first)

            renamed = skill.rename(skill.parent / "second")
            (renamed / "SKILL.md").write_text(instructions.replace("name: first", "name: second"))
            helper = renamed / "run"
            helper.unlink()
            second = commit()
            sync(second)
            self.assertEqual(lock.read_text().strip(), second)
            self.assertFalse((plugin / "skills/first").exists())
            self.assertFalse((plugin / "skills/second/run").exists())
            # A process can stop after replacing the files but before updating the lock.
            lock.write_text(first + "\n")
            sync(second)
            self.assertEqual(lock.read_text().strip(), second)

            (renamed / "references/guide.md").unlink()
            broken = commit()
            sync(broken, succeeds=False)
            self.assertEqual(lock.read_text().strip(), second)
            self.assertTrue((plugin / "skills/second/references/guide.md").is_file())
            sync("--check")
            (plugin / "skills/second/references/guide.md").write_text("Drift\n")
            sync("--check", succeeds=False)
            sync()
            sync("--check")


if __name__ == "__main__":
    unittest.main()
