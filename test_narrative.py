"""Regression tests for the static narrative extension; no third-party packages."""
from unittest.mock import Mock, patch
import unittest
from pathlib import Path
from build import markdown, chapter, inline
from narrative import blocks, render

class NarrativeTests(unittest.TestCase):
    def test_existing_markdown(self):
        source = 'A *quiet* line.\n\n**A fact.**\n\n> Quoted speech.\n\n* * *\n\n## A heading'
        self.assertEqual(markdown(source), '<p>A <em>quiet</em> line.</p>\n<p><strong>A fact.</strong></p>\n<blockquote><p>Quoted speech.</p></blockquote>\n<hr>\n<h2>A heading</h2>')

    def test_native_html_escaped(self):
        source = ':::system\nmessage: <img src=x onerror=alert(1)>\n:::'
        result = markdown(source)
        self.assertIn('&lt;img', result)
        self.assertNotIn('<img', result)

    def test_all_supported_demo_blocks(self):
        path = Path(__file__).parent / 'narrative_preview.md'
        data = chapter(path)
        self.assertTrue(data['narrative'])
        for kind in ('system','constellation','coins','scenario','clear','story','skill','item','status','pov','document','memory','effect','scene','warning'):
            self.assertIn(f'data-narrative="{kind}"',data['html'])
        self.assertIn('data-effect="activate"',data['html'])
        self.assertIn('data-effect="jackpot"',data['html'])

    def test_coins(self):
        self.assertIn('+1,250 C',markdown(':::coins\namount: 1250\n:::'))
        for amount in ('-1','1.5','0','Infinity','1234567890123'):
            with self.subTest(amount=amount),self.assertRaises(ValueError):
                markdown(f':::coins\namount: {amount}\n:::')

    def test_status_repeated_fields(self):
        result = markdown(':::status\nname: Test\nattribute: One\nattribute: Two\nitem: Key\n:::')
        self.assertIn('<li>One</li>',result)
        self.assertIn('<li>Two</li>',result)
        self.assertIn('<li>Key</li>',result)

    def test_invalid_blocks(self):
        for source in (':::bad\nmessage: X\n:::',':::system\nmessage: no closing',
                       ':::system\nmessage: A\nmessage: B\n:::',
                       ':::system\nunknown: A\n:::',':::system\ntitle: no message\n:::',
                       ':::effect\ntype: eval\n:::',':::scene\ntitle: x\natmosphere: bad\n:::'):
            with self.subTest(source=source), self.assertRaises(ValueError):
                markdown(source)

    def test_image_local_only(self):
        with patch.object(Path, 'is_file', lambda p: p.name == 'character.webp'):
            path = Path('mock-site')
            fields = {'name':['Person'],'image':['images/character.webp'],'caption':['Portrait']}
            out = render('portrait',fields,path,inline)
            self.assertIn('data-photo-full="images/character.webp"',out)
            for url in ('https://example.com/image.webp','images/../bad.webp','images/missing.webp'):
                with self.subTest(url=url),self.assertRaises(ValueError):
                    render('portrait',{**fields,'image':[url]},path,inline)

    def test_no_block_in_plain_chapter(self):
        path=Mock(stem='001')
        path.read_text.return_value='---\ntitle: Plain\n---\n\nPlain story.'
        data=chapter(path)
        self.assertNotIn('narrative',data)
        self.assertEqual(data['html'],'<p>Plain story.</p>')

    def test_inline_block_preserves_neighbor_text(self):
        self.assertEqual([kind for kind,_ in blocks('Before\n:::system\nmessage: Hello\n:::\nAfter')],[None,'system',None])

if __name__ == '__main__':
    unittest.main()
