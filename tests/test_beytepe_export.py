


import argparse
from io import BytesIO
import json
from pathlib import Path
import unittest
from urllib.request import urlopen
from zipfile import ZipFile


FIXTURE_LABEL = "Beytepe GeoJSON regression point"
EXPORT_URL = "http://127.0.0.1:3000/api/open-data/export"


class BeytepeExportTest(unittest.TestCase):
    archive_path = None

    def test_exported_point_is_in_beytepe(self):
        if self.archive_path is None:
            with urlopen(EXPORT_URL, timeout=20) as response:
                source = BytesIO(response.read())
        else:
            source = self.archive_path

        with ZipFile(source) as archive:
            self.assertIn("events.geojson", archive.namelist(), "Expected a point export")
            collection = json.loads(archive.read("events.geojson"))

        self.assertEqual(collection["type"], "FeatureCollection")
        matches = [
            feature for feature in collection["features"]
            if feature["properties"].get("description") == FIXTURE_LABEL
        ]
        self.assertEqual(len(matches), 1, "Expected exactly one labelled Beytepe point")
        feature = matches[0]
        self.assertEqual(feature["type"], "Feature")
        self.assertEqual(feature["geometry"]["type"], "Point")

        # Independent reference coordinates, in GeoJSON order (longitude, latitude).
        self.assertEqual(feature["geometry"]["coordinates"], [32.73185, 39.87009])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("zip_path", nargs="?", type=Path, help="Previously downloaded DiDE ZIP")
    BeytepeExportTest.archive_path = parser.parse_args().zip_path
    unittest.main(argv=["test_beytepe_export"], verbosity=2)
