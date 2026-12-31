"""Regression tests for the optional chapter-aware character encyclopedia."""
from pathlib import Path
import copy
import json
import unittest
from cast import compile_cast, load_cast, prose_blocks
from build import chapter

ROOT = Path(__file__).parent
ORV = ROOT / 'stories' / 'omniscient-readers-viewpoint-the-unwritten-saint'

class CastTests(unittest.TestCase):
    def setUp(self):
        self.chapters = [{'id':'001','html':'<p>First line.</p><p><strong>Ada</strong> arrives.</p><hr><section><p>Ada joins.</p></section>'},
                         {'id':'002','html':'<p>Ada leaves.</p>'}]
        self.raw = {'characters':[{'id':'ada','name':'Ada','aliases':['A.'],
            'events':[{'chapter':'001','at':'Ada arrives.','category':'People','role':'Traveler','summary':'A visitor'},
                      {'chapter':'001','at':'Ada joins.','relationship':'Ally'},
                      {'chapter':'002','at':'Ada leaves.','status':'Missing'}]}]}
    def test_blocks_match_direct_children(self):
        self.assertEqual(prose_blocks(self.chapters[0]),['First line.','Ada arrives.','','Ada joins.'])
    def test_compiles_only_public_reveal_coordinates(self):
        events = compile_cast(self.raw,self.chapters,ROOT)['characters'][0]['events']
        self.assertEqual([(e['index'],e['block']) for e in events],[(0,1),(0,3),(1,0)])
        self.assertNotIn('at',events[0])
    def test_unpublished_ambiguous_and_missing_anchors_fail(self):
        for chapter_id, anchor in [('003','Future'),('001','Missing'),('001','Ada')]:
            raw=copy.deepcopy(self.raw)
            raw['characters'][0]['events'][0].update(chapter=chapter_id,at=anchor)
            with self.subTest(anchor=anchor), self.assertRaises(ValueError):
                compile_cast(raw,self.chapters,ROOT)
    def test_duplicate_alias_rejected(self):
        raw=copy.deepcopy(self.raw)
        clone=copy.deepcopy(raw['characters'][0]);clone['id']='other';clone['name']='Other';clone['aliases']=['ada']
        raw['characters'].append(clone)
        with self.assertRaisesRegex(ValueError,'Ambiguous'):
            compile_cast(raw,self.chapters,ROOT)
    def test_actual_story_cast_compiles(self):
        chapters=[chapter(p) for p in sorted(ORV.glob('*.md')) if not p.name.startswith('_')]
        result=load_cast(ORV,chapters,ROOT/'site')
        self.assertGreaterEqual(len(result['characters']),22)
        for person in result['characters']:
            for event in person['events']:
                self.assertLess(event['index'],len(chapters))
                self.assertLess(event['block'],len(prose_blocks(chapters[event['index']])))
        public=json.dumps(result).lower()
        self.assertNotIn('eunchae survives',public)
        self.assertNotIn('will return',public)
    def test_unconfigured_story_has_no_cast(self):
        self.assertIsNone(load_cast(ROOT, self.chapters, ROOT/'site'))

if __name__ == '__main__':
    unittest.main()

