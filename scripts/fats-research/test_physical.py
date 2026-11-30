#!/usr/bin/env python3
"""Small offline failure-mode tests for the FATS research audit decoder."""
import copy
import importlib.util
import pathlib
import unittest

spec = importlib.util.spec_from_file_location("physical", pathlib.Path(__file__).with_name("verify_fats_physical.py"))
audit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audit)


def fixture():
    values = dict(query_id="activ_aggregate", geo="HU", period="2021", nace="C", indicator_code="EMP_NR",
                  c_ctrl="WRL_REST", obs_flag=None, status="published")
    return {"schema_version": "atlas-fats-store-v1", "columns": audit.COLUMNS.copy(),
            "queries": {"activ_aggregate": {}}, "record_count": 1,
            "dictionaries": {k: [v] for k, v in values.items()}, "rows": [[0, 0, 0, 0, 0, 0, 0, 0, 0]]}


class PhysicalAuditTest(unittest.TestCase):
    def test_genuine_zero_and_null_flag(self):
        key, value, flag = next(audit.decode_compact(fixture()))
        self.assertEqual(audit.oid(key), "activ_aggregate:HU:2021:C:EMP_NR:WRL_REST")
        self.assertEqual((value, flag), (0, None))

    def test_all_flags_preserved_on_withheld(self):
        doc = fixture()
        doc["rows"][0][6] = None
        doc["dictionaries"].update(obs_flag=["bd|C"], status=["confidential"])
        rows = list(audit.decode_compact(doc))
        self.assertEqual(rows[0][1:], (None, "bd|C"))
        doc["rows"][0][6] = 0
        with self.assertRaisesRegex(ValueError, "confidential"):
            list(audit.decode_compact(doc))

    def test_malformed_rows_and_schema(self):
        def rejects(edit):
            doc = fixture()
            edit(doc)
            with self.assertRaises(ValueError):
                list(audit.decode_compact(doc))

        rejects(lambda d: d.update(schema_version="atlas-fats-store-v99"))
        rejects(lambda d: d["columns"].reverse())
        rejects(lambda d: d.update(record_count=2))
        rejects(lambda d: d["dictionaries"].pop("period"))
        rejects(lambda d: d["dictionaries"]["geo"].append("HU"))
        rejects(lambda d: d["dictionaries"].update(geo=[None]))
        rejects(lambda d: d["rows"][0].pop())
        for invalid in [-1, 3, True, 0.0, "0", None]:
            with self.subTest(index=invalid):
                rejects(lambda d: d["rows"][0].__setitem__(0, invalid))
        for invalid in [True, float("nan"), float("inf"), "8.7"]:
            with self.subTest(number=invalid):
                rejects(lambda d: d["rows"][0].__setitem__(6, invalid))
        rejects(lambda d: d["queries"].clear())
        rejects(lambda d: d["dictionaries"].update(geo=["XX"]))
        rejects(lambda d: d.update(rows=d["rows"] * 2, record_count=2))

    def test_sparse_status_only_cell_and_axis_order(self):
        raw = {"version": "2.0", "class": "dataset", "id": ["x", "y"], "size": [2, 2],
               "dimension": {"x": {"category": {"index": {"B": 1, "A": 0}}},
                             "y": {"category": {"index": ["2021", "2022"]}}},
               "value": {"1": 0, "2": -1}, "status": {"2": "b", "3": "bd|C"}}
        rows = {(d["x"], d["y"]): (v, f) for d, v, f in audit.decode_jsonstat(raw)}
        self.assertEqual(rows, {("A", "2022"): (0, None), ("B", "2021"): (-1, "b"), ("B", "2022"): (None, "bd|C")})
        doc = copy.deepcopy(raw)
        doc["value"]["4"] = 7
        with self.assertRaisesRegex(ValueError, "index"):
            list(audit.decode_jsonstat(doc))
        raw["dimension"]["x"]["category"]["index"]["B"] = 0
        with self.assertRaisesRegex(ValueError, "positions"):
            list(audit.decode_jsonstat(raw))

    def test_control_labels_fail_closed(self):
        self.assertEqual(audit.category("CN_X_HK"), "individual economy")
        self.assertEqual(audit.category("HK"), "individual economy")
        self.assertEqual(audit.category("NA"), "individual economy")  # Namibia, separate from the null control in SBS.
        self.assertEqual(audit.category("INT_EU"), "EU grouping")
        with self.assertRaisesRegex(ValueError, "unreviewed"):
            audit.category("XX")

    def test_exact_threshold_and_positive_denominator(self):
        q = "ctrl_detail"
        def key(year, code):
            return ("HU", year, "C", "EMP_NR", code)
        data = {key("2021", "HK"): (999, None), key("2021", "WRL_REST"): (100000, None),
                key("2022", "HK"): (0, None), key("2022", "WRL_REST"): (0, None),
                key("2023", "NO"): (-2, None), key("2023", "WRL_REST"): (-100, None),
                key("2023", "JP"): (None, "|C")}
        included, _, rounded = audit.membership({q: data})
        self.assertNotIn((q, *key("2021", "HK")), included)
        self.assertNotIn((q, *key("2023", "NO")), included)
        self.assertIn((q, *key("2023", "JP")), included)
        self.assertEqual(len(rounded), 1)
        data[key("2022", "WRL_REST")] = (100, None)
        data[key("2022", "HK")] = (1, None)
        included, _, rounded = audit.membership({q: data})
        self.assertIn((q, *key("2021", "HK")), included)
        self.assertEqual(rounded, {})


if __name__ == "__main__":
    unittest.main()
