"""Check the independent research policy with archived Eurostat observations."""
import runpy
import unittest
from pathlib import Path

audit = runpy.run_path(str(Path(__file__).with_name('audit-share-pairs.py')))


class ShareAuditTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.sources = audit['Archive']()
        cls.candidate = audit['get_candidate'](cls.sources)
        cls.rows = audit['core_audit'](cls.sources, cls.candidate)
        cls.index = {}
        for (layer, geo, year, nace, var), row in cls.rows.items():
            cls.index.setdefault(((layer, nace, var), geo), {})[year] = row

    def test_sources_never_cross_tables(self):
        for row in self.rows.values():
            if row['share_pct'] is not None:
                n, d = (row[key].rsplit(':', 1)[0] for key in ('numerator_id', 'denominator_id'))
                self.assertEqual(n, d)
                self.assertGreater(row['denominator'], 0)

    def test_strict_and_qualified_subsets(self):
        common = audit['common_periods']
        series = ('ifats_ebs', 'C29_C30', 'EMP_NR')
        actual = common(self.index, series, ['HU', 'RO', 'RS'])
        self.assertEqual(actual['strict'], [])
        self.assertEqual(actual['qualified_parent_only'], ['2021', '2022', '2023', '2024'])
        headline = ('ifats_ebs', 'B-S_X_O_S94', 'EMP_NR')
        self.assertEqual(common(self.index, headline, ['HU', 'CZ'])['strict'], actual['published'])
        self.assertEqual(common(self.index, headline, ['HU', 'CZ', 'PL'])['strict'], [])
        self.assertEqual(common(self.index, ('ifats_fats', 'C', 'V12150'), ['RS', 'CZ'])['published'], [])
        with self.assertRaises(ValueError):
            common(self.index, series, [])

    def test_exact_confidential_sector_never_uses_parent(self):
        r = self.rows['ifats_ebs', 'RS', '2021', 'C19', 'AV_MEUR']
        self.assertEqual(r['population'], 'exact_confidential')
        self.assertIn('C', r['population_sbs_flag'])
        self.assertIsNone(r['population_ratio'])
        self.assertIsNotNone(r['share_pct'])
        self.assertEqual(r['eligibility'], 'population_unverified')

    def test_unclipped_and_zero_accounting_values(self):
        self.assertLess(self.rows['ifats_ebs', 'HR', '2021', 'H51', 'AV_MEUR']['share_pct'], 0)
        self.assertGreater(self.rows['ifats_ebs', 'SK', '2022', 'D', 'AV_MEUR']['share_pct'], 100)
        self.assertEqual(self.rows['ifats_ebs', 'RS', '2021', 'Q87_Q88', 'AV_MEUR']['share_pct'], 0)
        share, cell = audit['share'], audit['Cell']
        self.assertIsNone(share(cell(10, ''), cell(-20, '')))
        self.assertIsNone(share(cell(0, ''), cell(0, '')))
        self.assertIsNone(share(cell(None, 'd|C'), cell(10, '')))

    def test_history_breaks_but_same_year_can_remain_eligible(self):
        link = audit['history_link']
        serbia = self.rows['ifats_ebs', 'RS', '2021', 'C', 'EMP_NR']
        self.assertEqual(serbia['eligibility'], 'strict')
        self.assertIn('b', serbia['num_flag'] + serbia['den_flag'])
        self.assertFalse(serbia['line_from_previous_year'])
        hu20 = self.rows['ifats_fats', 'HU', '2020', 'C', 'V16110']
        hu21 = self.rows['ifats_ebs', 'HU', '2021', 'C', 'EMP_NR']
        self.assertFalse(link(hu20, hu21))
        later = self.rows['ifats_ebs', 'HU', '2024', 'C', 'EMP_NR']
        self.assertFalse(link(hu21, later))

    def test_poland_denominators_and_independent_egi(self):
        for year, foreign, all_, flag in [('2022', 2425082, 7229750, 'd'), ('2023', 2344655, 11524332, 'b')]:
            r = self.rows['ifats_ebs', 'PL', year, 'B-S_X_O_S94', 'EMP_NR']
            self.assertEqual((r['numerator'], r['denominator'], r['num_flag'], r['den_flag']), (foreign, all_, 'd', flag))
            self.assertEqual(r['eligibility'], 'definition_or_population_mismatch')
        p = self.rows['ifats_fats', 'PL', '2018', 'B-N_S95_X_K', 'V16110']
        self.assertEqual((p['num_flag'], p['den_flag'], p['population_sbs_flag']), ('bd', 'bd', 'b'))
        p = self.rows['ifats_fats', 'PL', '2020', 'B-N_S95_X_K', 'V16110']
        k = audit['Key']('egi_employment', 'PL', '2020', 'B-N_S95_X_K', 'EMP_PC', 'NA')
        self.assertEqual(str(self.sources.get(k).value), '20.13')
        self.assertEqual(str(round(p['share_pct'], 2)), '30.87')
        self.assertFalse(p['line_from_previous_year'])

    def test_two_slices_share_publisher_release_and_separate_fetches(self):
        n = audit['Key']('activ_controlling', 'HU', '2024', 'C29_C30', 'EMP_NR', 'DE')
        d = n._replace(query='activ_aggregate', controller='WRL_REST')
        self.assertTrue(n in self.candidate and d in self.candidate)
        mn, md = self.sources.queries[n.query], self.sources.queries[d.query]
        self.assertEqual((mn['table'], mn['updated']), (md['table'], md['updated']))
        self.assertNotEqual(mn['retrieved_at'], md['retrieved_at'])
        self.assertEqual(round(audit['share'](self.sources.get(n), self.sources.get(d))), 53)
        self.assertNotIn('INT_EU', audit['ECONOMIES'])


if __name__ == '__main__':
    unittest.main()
