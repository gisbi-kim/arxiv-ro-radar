import unittest
from pdf_affiliations import parse, parse_html, catalog


class FirstPageTests(unittest.TestCase):
    def setUp(self):
        self.lookup = catalog({'sample': {'top': [['Example University', 2], ['Example Institute', 1]],
                                          'countries': ['US', 'KR']}})

    def extract(self, header, bottom):
        blocks = [(100, 110, 450, 135, header), (42, 680, 271, 745, bottom)]
        return parse(blocks, ['Jay Lee', 'Jane Lee', 'Ken Kim'], 2, self.lookup)

    def test_numbered_lower_left(self):
        result = self.extract('Jay Lee1,2 Jane Lee1 Ken Kim2',
                              '1Example University 2Example Institute')
        self.assertEqual(result['covered'], 3)
        self.assertEqual(dict(result['top']), {'Example Institute': 2, 'Example University': 2})
        self.assertEqual(result['countries'], ['KR', 'US'])

    def test_shared(self):
        result = self.extract('', '1All authors are with Example University.')
        self.assertEqual(result['top'], [('Example University', 3)])

    def test_named(self):
        result = self.extract('', 'Jay Lee and Jane Lee are with Example University. K. Kim is with Example Institute.')
        self.assertEqual(dict(result['top']), {'Example Institute': 1, 'Example University': 2})

    def test_ambiguous_or_funding(self):
        self.assertIsNone(self.extract('', 'J. Lee is with Example University. Funded by Example Institute.'))

    def test_html_structured_multi_org(self):
        html = '''
        <div class="ltx_authors">
          <span class="ltx_creator ltx_role_author">
            <span class="ltx_personname">Chaehyun Kim</span>
            <span class="ltx_contact ltx_role_affiliation">NVIDIA</span>
            <span class="ltx_contact ltx_role_affiliation">KAIST</span>
          </span>
          <span class="ltx_creator ltx_role_author">
            <span class="ltx_personname">Min-Hung Chen, Yu-Chiang Frank Wang</span>
            <span class="ltx_contact ltx_role_affiliation">NVIDIA</span>
          </span>
        </div>
        <div class="ltx_abstract">Abstract text</div>
        '''
        result = parse_html(html, ['Chaehyun Kim', 'Min-Hung Chen', 'Yu-Chiang Frank Wang'], 1, self.lookup)
        self.assertEqual(result['covered'], 3)
        self.assertEqual(dict(result['top'])['NVIDIA'], 3)
        self.assertEqual(dict(result['top'])['Korea Advanced Institute of Science and Technology'], 1)
        self.assertNotIn('pdf', result)

    def test_html_thanks_footnote(self):
        html = '''
        <div class="ltx_authors">
          <span class="ltx_creator ltx_role_author">
            <span class="ltx_personname">Xuran Hu</span>
            <span class="ltx_author_notes">
              <span class="ltx_note_content">† thanks: Xuran Hu and Wufan Zhao are with The Hong Kong University of Science and Technology (Guangzhou).</span>
            </span>
          </span>
        </div>
        <div class="ltx_abstract">Abstract</div>
        '''
        result = parse_html(html, ['Xuran Hu', 'Wufan Zhao'], 1, self.lookup)
        self.assertEqual(result['covered'], 2)
        self.assertIn('Hong Kong University of Science and Technology (Guangzhou)', dict(result['top']))

    def test_html_email_fallback(self):
        html = '''
        <div class="ltx_authors">
          <span class="ltx_creator ltx_role_author">
            <span class="ltx_personname">Alice Smith</span>
            <span class="ltx_contact ltx_role_email">alice@stanford.edu</span>
          </span>
          <span class="ltx_creator ltx_role_author">
            <span class="ltx_personname">Bob Jones</span>
            <span class="ltx_contact ltx_role_email">bob@mit.edu</span>
          </span>
        </div>
        <div class="ltx_abstract">Abstract</div>
        '''
        result = parse_html(html, ['Alice Smith', 'Bob Jones'], 1, self.lookup)
        self.assertEqual(result['covered'], 2)
        self.assertIn('Stanford University', dict(result['top']))
        self.assertIn('Massachusetts Institute of Technology', dict(result['top']))


if __name__ == '__main__':
    unittest.main()
