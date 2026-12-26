import unittest
from pdf_affiliations import parse, catalog


class FirstPageTests(unittest.TestCase):
    def extract(self, header, bottom):
        lookup = catalog({'sample': {'top': [['Example University', 2], ['Example Institute', 1]],
                                     'countries': ['US', 'KR']}})
        blocks = [(100,110,450,135,header),(42,680,271,745,bottom)]
        return parse(blocks, ['Jay Lee', 'Jane Lee', 'Ken Kim'], 2, lookup)

    def test_numbered_lower_left(self):
        result = self.extract('Jay Lee1,2 Jane Lee1 Ken Kim2',
                              '1Example University 2Example Institute')
        self.assertEqual(result['covered'], 3)
        self.assertEqual(dict(result['top']), {'Example Institute':2,'Example University':2})
        self.assertEqual(result['countries'], ['KR','US'])

    def test_shared(self):
        result = self.extract('', '1All authors are with Example University.')
        self.assertEqual(result['top'], [('Example University',3)])

    def test_named(self):
        result = self.extract('', 'Jay Lee and Jane Lee are with Example University. K. Kim is with Example Institute.')
        self.assertEqual(dict(result['top']), {'Example Institute':1,'Example University':2})

    def test_ambiguous_or_funding(self):
        self.assertIsNone(self.extract('', 'J. Lee is with Example University. Funded by Example Institute.'))


if __name__ == '__main__':
    unittest.main()
