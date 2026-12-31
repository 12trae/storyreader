"""Regression tests for Greyrat's manuscript-preserving presentation."""
import copy
import json
from pathlib import Path
import tempfile
import unittest
from build import chapter, inline
from cast import load_cast, prose_blocks
from journal import apply_journal

ROOT = Path(__file__).parent
STORY = ROOT / 'stories' / 'mushoku-tensei-the-other-greyrat'

class GreyratTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.originals = [chapter(p) for p in sorted(STORY.glob('*.md')) if not p.name.startswith('_')]
        cls.chapters = copy.deepcopy(cls.originals)
        cls.cast = load_cast(STORY, cls.chapters, ROOT/'site')
        cls.original_cast = copy.deepcopy(cls.cast)
        apply_journal(STORY, cls.chapters, ROOT/'site', inline, cls.cast)

    def test_manuscripts_unchanged(self):
        for old, new in zip(self.originals, self.chapters):
            self.assertEqual(old['words'], new['words'])
            self.assertEqual(old['html'], '\n'.join(line for line in new['html'].split('\n') if not line.startswith('<section data-editorial="true"')))
        self.assertGreaterEqual(sum(c['html'].count('data-editorial="true"') for c in self.chapters), 24)

    def test_cast_reveal_coordinates_preserved(self):
        self.assertGreaterEqual(len(self.cast['characters']), 34)
        for old, new in zip(self.original_cast['characters'], self.cast['characters']):
            for e, f in zip(old['events'], new['events']):
                self.assertEqual(prose_blocks(self.originals[e['index']])[e['block']],
                                 prose_blocks(self.chapters[f['index']])[f['block']])

    def test_invalid_journal_rejected(self):
        for chapter_id, anchor in [('999','Unpublished'), ('001','Nonexistent passage abc123')]:
            with tempfile.TemporaryDirectory() as tmp:
                folder = Path(tmp)
                (folder/'journal.json').write_text(json.dumps({'entries':[{
                    'chapter':chapter_id,'at':anchor,'kind':'scene','fields':{'title':'Secret'}
                }]}))
                with self.assertRaises(ValueError):
                    apply_journal(folder, copy.deepcopy(self.originals), ROOT/'site', inline)
