"""tools/docs.py on a tiny repo: python3 tools/test_docs.py"""
import os, subprocess, tempfile, unittest
import docs

README = "- **Question:** does it?\n- **Found:** not yet\n- **Owner:** someone\n- **Decide by:** 2027-01-31\n"


class Docs(unittest.TestCase):
    def found(self, files, today="2027-01-01", nightly=False):
        with tempfile.TemporaryDirectory() as d:
            for f, text in files.items():
                os.makedirs(os.path.dirname(os.path.join(d, f)), exist_ok=True)
                open(os.path.join(d, f), "w").write(text)
            subprocess.run(["git", "init", "-q", d], check=True)
            return docs.check(d, today, nightly)

    def test_a_page_is_linked_from_a_readme_of_its_folder_or_above(self):
        self.assertEqual(self.found({"a/README.md": "[b](pages/b.md)", "a/pages/b.md": "x"}), ([], []))
        self.assertEqual(self.found({"README.md": "a/pages/b.md", "a/pages/b.md": "x"}), ([], []))
        self.assertIn("a/pages/b.md", self.found({"a/README.md": "see pages/", "a/pages/b.md": "x"})[0][0])
        # another page's name that ends the same is not a link to it
        self.assertEqual(len(self.found({"README.md": "web-b.md", "b.md": "x"})[0]), 1)

    def test_one_short_agents_file(self):
        self.assertEqual(self.found({"AGENTS.md": "x\n" * 60, "CLAUDE.md": "@AGENTS.md\n"}), ([], []))
        self.assertEqual(len(self.found({"AGENTS.md": "x\n" * 61, "CLAUDE.md": "more rules", "a/CLAUDE.md": "x"})[0]), 3)

    def test_an_experiment_says_what_decides_it(self):
        self.assertEqual(self.found({"experiments/x/README.md": README}), ([], []))
        self.assertIn("Owner", self.found({"experiments/x/README.md": README.replace("Owner", "By")})[0][0])
        self.assertIn("experiments/x", self.found({"experiments/x/a.ts": ""})[0][0])

    def test_a_day_gone_by_fails_only_the_nightly_run(self):
        late = {"experiments/x/README.md": README}
        self.assertEqual([len(k) for k in self.found(late, "2027-02-01")], [0, 1])
        self.assertEqual([len(k) for k in self.found(late, "2027-02-01", nightly=True)], [1, 0])

    def test_nothing_outside_uses_an_experiment(self):
        x = {"experiments/x/README.md": README, "experiments/x/a.ts": "import '../../experiments/x/b'"}
        self.assertEqual(self.found(x), ([], []))
        self.assertIn("sdk/s.ts", self.found({**x, "sdk/s.ts": "import '../experiments/x/a'"})[0][0])


unittest.main()
